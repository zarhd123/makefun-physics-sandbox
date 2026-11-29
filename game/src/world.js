// The world: the engine plus the game around it — the mode (free play, Bridge Run,
// Knockdown), the ground and platforms, the bodies, the dust and debris particles,
// the score and the win checks. The renderer reads only this state; input writes to it
// through the spawn and tool functions below.

import { FIELD, GRAVITY, PARTS, STEP, SUBSTEPS, WORLD } from './config.js';
import { addSegment, createEngine, particleSpeed, stepEngine } from './physics.js';
import { bodyCentre, makeBall, makeBlock, makePlank, makeRope, makeSpring, makeWheel, pinParticle, removeBody, togglePin } from './parts.js';
import { mulberry32 } from './random.js';

export const MODE_FREE = 'free';
export const MODE_BRIDGE = 'bridge';
export const MODE_KNOCK = 'knock';

export const EVENT_WIN = 1;
export const EVENT_BREAK = 2;
export const EVENT_SCORE = 4;

const BRIDGE_GAP = { x1: 640, x2: 940 };
const BRIDGE_BUDGET = { plank: 10, block: 6, ball: 2, wheel: 0, spring: 4, rope: 4 };
const KNOCK_BALLS = 5;
const KNOCK_TARGET = 8;

function buildGround(engine, mode) {
  engine.segments.length = 0;
  if (mode === MODE_BRIDGE) {
    // A pit in the middle: the ball must cross it on the player's bridge.
    addSegment(engine, WORLD.x, WORLD.groundY, BRIDGE_GAP.x1, WORLD.groundY);
    addSegment(engine, BRIDGE_GAP.x2, WORLD.groundY, WORLD.x + WORLD.width, WORLD.groundY);
    // Pit walls and floor, deep enough that a fallen ball is lost.
    addSegment(engine, BRIDGE_GAP.x1, WORLD.groundY, BRIDGE_GAP.x1, WORLD.groundY + 220);
    addSegment(engine, BRIDGE_GAP.x2, WORLD.groundY, BRIDGE_GAP.x2, WORLD.groundY + 220);
    addSegment(engine, BRIDGE_GAP.x1, WORLD.groundY + 220, BRIDGE_GAP.x2, WORLD.groundY + 220);
    // A launch ramp at the pit's left lip, rising to deck height (a plank top sits at
    // groundY - 10), so the cargo ball rolls onto the player's bridge without a step.
    addSegment(engine, 596, WORLD.groundY, BRIDGE_GAP.x1, WORLD.groundY - 10);
  } else {
    addSegment(engine, WORLD.x, WORLD.groundY, WORLD.x + WORLD.width, WORLD.groundY);
  }
  if (mode === MODE_KNOCK) {
    // The platform the tower stands on, high on the right.
    addSegment(engine, 980, 470, 1200, 470);
    addSegment(engine, 980, 470, 980, WORLD.groundY);
    addSegment(engine, 1200, 470, 1200, WORLD.groundY);
  }
}

function buildTower(state, rng) {
  // A pyramid tower of blocks on the platform: the knockdown target.
  const baseY = 470;
  const rows = [5, 4, 3, 2, 1];
  rows.forEach((count, row) => {
    const y = baseY - 32 - row * 64;
    for (let i = 0; i < count; i += 1) {
      const x = 1090 + (i - (count - 1) / 2) * 66 + (rng() - 0.5) * 4;
      state.bodies.push(makeBlock(state.engine, x, y, (rng() - 0.5) * 0.03));
    }
  });
  // A crown ball on top, worth double when it falls.
  state.bodies.push(makeBall(state.engine, 1090, baseY - 32 - 5 * 64 - 10));
}

export function createWorld(seed) {
  const rng = mulberry32(seed);
  const engine = createEngine();
  const state = {
    engine,
    rng,
    mode: MODE_FREE,
    bodies: [],
    fx: [], // { x, y, vx, vy, life, maxLife, size, color }
    score: 0,
    partsUsed: 0,
    spent: 0,
    budget: null,
    ballsLeft: 0,
    cargo: null, // the bridge-run ball, once launched
    cargoState: 'idle', // idle | rolling | won | lost
    knockFallen: 0,
    knockTotal: 0,
    won: false,
    winText: '',
    time: 0,
    quake: 0,
    motor: 0, // -1 | 0 | 1, driving wheels
    events: 0,
    message: '',
  };
  engine.onBreak = (c, x, y) => {
    state.events |= EVENT_BREAK;
    burst(state, x, y, 14, '#e63946', 260);
  };
  engine.onImpact = (x, y, speed) => {
    if (speed > 14) burst(state, x, y, Math.min(10, speed / 6), '#cbb98a', 120);
  };
  setMode(state, MODE_FREE);
  return state;
}

export function setMode(state, mode) {
  state.mode = mode;
  state.engine.particles.length = 0;
  state.engine.constraints.length = 0;
  state.bodies.length = 0;
  state.fx.length = 0;
  state.score = 0;
  state.partsUsed = 0;
  state.spent = 0;
  state.won = false;
  state.winText = '';
  state.cargo = null;
  state.cargoState = 'idle';
  state.knockFallen = 0;
  state.motor = 0;
  state.message = '';
  buildGround(state.engine, mode);
  if (mode === MODE_BRIDGE) {
    state.budget = { ...BRIDGE_BUDGET };
    state.message = 'Build a bridge over the pit — nail planks down with the Pin tool — then press RUN BALL.';
  } else if (mode === MODE_KNOCK) {
    state.budget = null;
    state.ballsLeft = KNOCK_BALLS;
    state.knockTotal = 15;
    buildTower(state, state.rng);
    state.message = `Knock ${KNOCK_TARGET} blocks off the platform — ${KNOCK_BALLS} cannon balls. Click the sky to drop one.`;
  } else {
    state.budget = null;
    state.message = 'Build anything. Drag parts to throw them. Press QUAKE to shake the world.';
    // A starter scene so free play never opens empty: a small tower and a ball.
    state.bodies.push(makeBlock(state.engine, 700, WORLD.groundY - 32, 0));
    state.bodies.push(makeBlock(state.engine, 700, WORLD.groundY - 96, 0));
    state.bodies.push(makePlank(state.engine, 700, WORLD.groundY - 138, 0));
    state.bodies.push(makeBall(state.engine, 520, WORLD.groundY - 120));
  }
}

export function burst(state, x, y, count, color, speed) {
  for (let i = 0; i < count; i += 1) {
    const a = state.rng() * Math.PI * 2;
    const v = (0.3 + state.rng() * 0.7) * speed;
    state.fx.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 60, life: 0.5 + state.rng() * 0.4, maxLife: 0.9, size: 2 + state.rng() * 3, color });
  }
  if (state.fx.length > 400) state.fx.splice(0, state.fx.length - 400);
}

export function findBodyAt(state, x, y, radius = 40) {
  let best = null;
  let bestD = radius * radius;
  for (const body of state.bodies) {
    for (const p of body.particles) {
      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
      if (d < bestD) {
        bestD = d;
        best = body;
      }
    }
  }
  return best;
}

export function findNearParticle(state, x, y, radius = 46) {
  let best = null;
  let bestD = radius * radius;
  for (const p of state.engine.particles) {
    if (p.pinMark) continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  return best;
}

/** Spend budget and place a part; returns the body or null when it cannot be placed. */
export function spawnPart(state, kind, x, y, angle = 0) {
  if (state.budget && state.budget[kind] !== undefined) {
    if (state.budget[kind] <= 0) {
      state.message = `Out of ${PARTS[kind].label}s — erase one to get it back.`;
      return null;
    }
    state.budget[kind] -= 1;
  }
  let body = null;
  if (kind === 'block') body = makeBlock(state.engine, x, y, angle);
  else if (kind === 'plank') body = makePlank(state.engine, x, y, angle);
  else if (kind === 'ball') body = makeBall(state.engine, x, y);
  else if (kind === 'wheel') body = makeWheel(state.engine, x, y);
  if (!body) return null;
  state.bodies.push(body);
  state.partsUsed += 1;
  state.spent += PARTS[kind].cost;
  state.score += 5;
  return body;
}

export function spawnLink(state, kind, x1, y1, x2, y2) {
  if (state.budget && state.budget[kind] !== undefined) {
    if (state.budget[kind] <= 0) {
      state.message = `Out of ${PARTS[kind].label}s.`;
      return null;
    }
    state.budget[kind] -= 1;
  }
  const body = kind === 'spring'
    ? makeSpring(state.engine, x1, y1, x2, y2, (x, y) => findNearParticle(state, x, y))
    : makeRope(state.engine, x1, y1, x2, y2, (x, y) => findNearParticle(state, x, y));
  if (!body) return null;
  state.bodies.push(body);
  state.partsUsed += 1;
  state.spent += PARTS[kind].cost;
  return body;
}

export function eraseAt(state, x, y) {
  const body = findBodyAt(state, x, y, 46);
  if (!body) return false;
  if (state.budget && body.kind in (state.budget ?? {})) state.budget[body.kind] += 1;
  removeBody(state.engine, body);
  state.bodies = state.bodies.filter((b) => b !== body);
  if (state.cargo === body) {
    state.cargo = null;
    state.cargoState = 'idle';
  }
  burst(state, x, y, 10, '#adb5bd', 160);
  return true;
}

export function pinAt(state, x, y) {
  const body = findBodyAt(state, x, y, 46);
  if (!body) {
    pinParticle(state.engine, x, y);
    state.message = 'Anchor pinned. Springs and ropes can hold on to it.';
    return true;
  }
  return togglePin(body, x, y);
}

/** Launch the cargo ball in Bridge Run: it rolls from the left toward the goal. */
export function runCargo(state) {
  if (state.mode !== MODE_BRIDGE || state.cargoState === 'rolling') return;
  const ball = makeBall(state.engine, 330, WORLD.groundY - 30);
  const p = ball.particles[0];
  // A substep moves a particle by (x - px): 700 px/s is 5.83 px a substep. The deck
  // drains speed into its pinned ends, so the ball needs the extra pace to cross it.
  p.px = p.x - 5.83; // initial roll to the right, ~700 px/s
  state.bodies.push(ball);
  state.cargo = ball;
  state.cargoState = 'rolling';
  state.message = 'Ball rolling…';
}

/** Drop a cannon ball from the sky in Knockdown; `vx` throws it sideways (px/s). */
export function dropCannonBall(state, x, y, vx = 0) {
  if (state.mode !== MODE_KNOCK || state.ballsLeft <= 0 || state.won) return false;
  state.ballsLeft -= 1;
  const ball = makeBall(state.engine, Math.max(WORLD.x + 40, Math.min(WORLD.x + WORLD.width - 40, x)), Math.max(60, y));
  if (vx !== 0) ball.particles[0].px = ball.particles[0].x - vx * (STEP / SUBSTEPS);
  state.bodies.push(ball);
  burst(state, ball.particles[0].x, ball.particles[0].y, 6, '#ffb703', 120);
  return true;
}

/** Shake every loose particle: the collapse button. */
export function quake(state) {
  state.quake = 0.5;
  for (const p of state.engine.particles) {
    if (p.invMass === 0) continue;
    p.px -= (state.rng() - 0.5) * 26;
    p.py -= state.rng() * 10;
  }
  state.message = 'Earthquake!';
}

export function setGravity(state, on) {
  state.engine.gravity = on ? GRAVITY : 0;
  state.message = on ? 'Gravity on.' : 'Zero gravity — everything floats.';
}

/** Drive motorised wheels: holding right pushes attached wheels right, left the reverse. */
function driveWheels(state, dt) {
  if (state.motor === 0) return;
  for (const body of state.bodies) {
    if (body.kind !== 'wheel') continue;
    const p = body.particles[0];
    // Only wheels joined to something (an axle constraint) count as driven.
    const attached = state.engine.constraints.some((c) => (c.a === p || c.b === p) && c.kind === 'rod');
    if (!attached) continue;
    // A steady push of ~400 px/s^2: one px kick per step, sized for a substep.
    p.px -= state.motor * 400 * STEP * (STEP / SUBSTEPS);
  }
}

function checkBridgeWin(state) {
  if (state.mode !== MODE_BRIDGE || !state.cargo || state.cargoState !== 'rolling') return;
  const c = bodyCentre(state.cargo);
  const p = state.cargo.particles[0];
  // particleSpeed divides a per-substep displacement, so it takes the substep length.
  const speed = particleSpeed(p, STEP / SUBSTEPS);
  if (c.x > 960 && c.x < 1230 && c.y > WORLD.groundY - 60 && speed < 60) {
    state.cargoState = 'won';
    state.won = true;
    const stars = state.spent <= 220 ? 3 : state.spent <= 320 ? 2 : 1;
    state.score += 500 + stars * 200;
    state.winText = `Bridge crossed! ${stars} star${stars > 1 ? 's' : ''} — ${state.partsUsed} parts, ${state.spent} credits.`;
    state.events |= EVENT_WIN;
    burst(state, c.x, c.y, 40, '#57cc99', 320);
  } else if (c.y > WORLD.groundY + 120 || (speed < 8 && state.time > 1 && c.x < 600)) {
    state.cargoState = 'lost';
    state.message = 'The ball fell in the pit — or stalled. Adjust the bridge and press RUN BALL again.';
    removeBody(state.engine, state.cargo);
    state.bodies = state.bodies.filter((b) => b !== state.cargo);
    state.cargo = null;
  }
}

function checkKnockWin(state) {
  if (state.mode !== MODE_KNOCK || state.won) return;
  let fallen = 0;
  for (const body of state.bodies) {
    if (body.kind !== 'block' && body.kind !== 'ball') continue;
    const c = bodyCentre(body);
    if (c.y > 480 || c.x < 960 || c.x > 1230) fallen += 1;
  }
  if (fallen !== state.knockFallen) {
    state.score += (fallen - state.knockFallen) * 50;
    state.knockFallen = fallen;
    state.events |= EVENT_SCORE;
  }
  if (fallen >= KNOCK_TARGET) {
    state.won = true;
    state.winText = `Tower down! ${fallen} blocks off the platform with ${KNOCK_BALLS - state.ballsLeft} ball${KNOCK_BALLS - state.ballsLeft === 1 ? '' : 's'}.`;
    state.events |= EVENT_WIN;
    burst(state, 1090, 430, 50, '#ffb703', 360);
  } else if (state.ballsLeft === 0 && state.knockFallen < KNOCK_TARGET) {
    // No balls left: the player can still shove blocks by hand — no hard fail.
    state.message = `No cannon balls left — ${state.knockFallen}/${KNOCK_TARGET} down. Drag blocks off by hand, or reset.`;
  }
}

export function stepWorld(state, dt) {
  state.time += dt;
  if (state.quake > 0) state.quake = Math.max(0, state.quake - dt);
  driveWheels(state, dt);
  stepEngine(state.engine, dt);
  for (const fx of state.fx) {
    fx.life -= dt;
    fx.x += fx.vx * dt;
    fx.y += fx.vy * dt;
    fx.vy += 500 * dt;
  }
  state.fx = state.fx.filter((f) => f.life > 0);
  checkBridgeWin(state);
  checkKnockWin(state);
}

export function takeEvents(state) {
  const e = state.events;
  state.events = 0;
  return e;
}

/** Everything the renderer and the HUD need, in one snapshot. */
export function snapshot(state) {
  return {
    mode: state.mode,
    bodies: state.bodies,
    fx: state.fx,
    score: state.score,
    partsUsed: state.partsUsed,
    spent: state.spent,
    budget: state.budget,
    ballsLeft: state.ballsLeft,
    cargoState: state.cargoState,
    knockFallen: state.knockFallen,
    knockTarget: KNOCK_TARGET,
    won: state.won,
    winText: state.winText,
    message: state.message,
    time: state.time,
    quake: state.quake,
    gravity: state.engine.gravity > 0,
    gap: state.mode === MODE_BRIDGE ? BRIDGE_GAP : null,
    particles: state.engine.particles,
    segments: state.engine.segments,
  };
}

export { BRIDGE_GAP, KNOCK_BALLS, KNOCK_TARGET };
