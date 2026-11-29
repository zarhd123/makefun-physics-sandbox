// The screenshot scenes behind ?shot=cover|vehicle|build|chaos. Each one builds a real
// scene with the game's own spawn functions, then steps the real physics forward for a
// fixed number of steps, so the frame is what the game really looks like mid-play and
// the same seed always gives the same frame. Cover: a busy workshop mid-collapse.
// Vehicle: a wheel-and-plank car mid-flight. Build: a bridge half-built over the pit,
// toolbar and goal visible. Chaos: the knockdown tower mid-topple.

import { STEP, SUBSTEPS, WORLD } from './config.js';
import { createConstraint } from './physics.js';
import { bodyCentre, makeBall, makeBlock, makePlank, makeWheel, pinParticle, togglePin } from './parts.js';
import { MODE_BRIDGE, MODE_FREE, MODE_KNOCK, dropCannonBall, quake, setMode, spawnLink, spawnPart, stepWorld } from './world.js';
import { SCREEN_PLAY } from './render.js';

/** Bolt a wheel to a chassis: a rod from the wheel's particle to a chassis corner. */
function attachWheel(state, chassis, wheel, corner) {
  const con = createConstraint(wheel.particles[0], chassis.particles[corner], 1, 0, 'rod');
  state.engine.constraints.push(con);
  chassis.constraints.push(con);
  wheel.constraints.push(con);
}

/** A plank-and-wheels car at (x, y), thrown with velocity (vx, vy) in px/s. */
function buildCar(state, x, y, vx, vy) {
  const chassis = makePlank(state.engine, x, y, -0.08);
  state.bodies.push(chassis);
  const w1 = makeWheel(state.engine, x - 52, y + 16);
  const w2 = makeWheel(state.engine, x + 52, y + 16);
  state.bodies.push(w1, w2);
  attachWheel(state, chassis, w1, 3);
  attachWheel(state, chassis, w2, 2);
  // A substep moves a particle by (x - px), so a velocity v needs a px offset of
  // v * STEP / SUBSTEPS, not v * STEP.
  const dt = STEP / SUBSTEPS;
  for (const body of [chassis, w1, w2]) {
    for (const p of body.particles) {
      p.px = p.x - vx * dt;
      p.py = p.y - vy * dt;
    }
  }
  return chassis;
}

function stepN(state, n) {
  for (let i = 0; i < n; i += 1) stepWorld(state, STEP);
}

function stageCover(state) {
  setMode(state, MODE_FREE);
  // A tall three-column tower on the right, mid-stack.
  for (let row = 0; row < 4; row += 1) {
    for (const cx of [940, 1004, 1068]) {
      state.bodies.push(makeBlock(state.engine, cx, WORLD.groundY - 32 - row * 64, row % 2 ? 0.03 : -0.02));
    }
  }
  state.bodies.push(makePlank(state.engine, 1004, WORLD.groundY - 288, 0.04));
  state.bodies.push(makeBall(state.engine, 1004, WORLD.groundY - 330));
  // A car flying in from the left, and balls raining.
  buildCar(state, 480, 300, 420, -300);
  state.bodies.push(makeBall(state.engine, 640, 150));
  state.bodies.push(makeBall(state.engine, 760, 90));
  state.bodies.push(makeBlock(state.engine, 820, 200, 0.5));
  // A wrecking ball on a rope, swinging from a pinned anchor.
  pinParticle(state.engine, 820, 140);
  spawnLink(state, 'rope', 820, 140, 820, 300);
  state.bodies.push(makeBall(state.engine, 820, 322));
  quake(state);
  stepN(state, 35);
  return { screen: SCREEN_PLAY, mode: MODE_FREE };
}

function stageVehicle(state) {
  setMode(state, MODE_FREE);
  // A launch ramp of planks on the left, the car already airborne over it.
  state.bodies.push(makePlank(state.engine, 420, WORLD.groundY - 30, -0.35));
  state.bodies.push(makeBlock(state.engine, 420, WORLD.groundY - 70, 0));
  state.bodies.push(makePlank(state.engine, 560, WORLD.groundY - 12, -0.12));
  buildCar(state, 620, 330, 480, -330);
  state.bodies.push(makeBall(state.engine, 900, 200));
  state.bodies.push(makeBall(state.engine, 980, 120));
  stepN(state, 40);
  return { screen: SCREEN_PLAY, mode: MODE_FREE };
}

function stageBuild(state) {
  setMode(state, MODE_BRIDGE);
  // A bridge half-built: two planks spanning the pit at deck height, each nailed
  // down at its far end (two pinned corners hold a plank rigid — the Pin tool),
  // meeting in the middle; a block stack and the cargo ball waiting on the left.
  const plankA = spawnPart(state, 'plank', 715, WORLD.groundY - 1, 0.02);
  const plankC = spawnPart(state, 'plank', 865, WORLD.groundY - 1, -0.02);
  if (plankA) {
    togglePin(plankA, 635, WORLD.groundY - 10);
    togglePin(plankA, 635, WORLD.groundY + 8);
    // The joint: a plank pinned at one end only sags at the free end, so the
    // two planks meet in a valley the ball cannot climb out of — nail the joint too.
    togglePin(plankA, 790, WORLD.groundY - 10);
    togglePin(plankA, 790, WORLD.groundY + 8);
  }
  if (plankC) {
    togglePin(plankC, 945, WORLD.groundY - 10);
    togglePin(plankC, 945, WORLD.groundY + 8);
    togglePin(plankC, 790, WORLD.groundY - 10);
    togglePin(plankC, 790, WORLD.groundY + 8);
  }
  spawnPart(state, 'block', 440, WORLD.groundY - 32, 0);
  spawnPart(state, 'block', 440, WORLD.groundY - 96, 0);
  spawnPart(state, 'ball', 300, WORLD.groundY - 30);
  spawnPart(state, 'ball', 365, WORLD.groundY - 30);
  stepN(state, 45);
  return { screen: SCREEN_PLAY, mode: MODE_BRIDGE };
}

function stageChaos(state) {
  setMode(state, MODE_KNOCK);
  // Five cannon balls from above, spread across the tower — the way a player wins
  // it by clicking: the same drops the playtest verifies reach 8 fallen.
  for (const x of [980, 1040, 1100, 1160, 1210]) dropCannonBall(state, x, 80);
  stepN(state, 150);
  return { screen: SCREEN_PLAY, mode: MODE_KNOCK };
}

/** Set `state` to the named scene and return the screen to draw over it. */
export function stageShot(name, state) {
  if (name === 'vehicle') return stageVehicle(state);
  if (name === 'build') return stageBuild(state);
  if (name === 'chaos') return stageChaos(state);
  return stageCover(state);
}
