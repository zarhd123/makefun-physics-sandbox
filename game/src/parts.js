// Part factory: turn a toolbar choice into engine particles and constraints, and
// describe a body for the renderer. A body is { kind, particles, constraints, ... }
// and owns the particles it adds to the engine, so erasing one removes exactly those.
//
// Density sets inverse mass: heavier parts fall harder and push lighter ones around.
// A box's corners get a small collision radius so its edges rest on the ground.

import { PARTS } from './config.js';
import { createConstraint, createParticle } from './physics.js';

let nextId = 1;

/** Mass from area and density, in the engine's arbitrary units. */
function massOf(area, density) {
  return Math.max(0.5, area * density * 0.00045);
}

function addBox(engine, cx, cy, w, h, angle, density, kind, extra = {}) {
  const m = massOf(w * h, density);
  const inv = 1 / m;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const hw = w / 2;
  const hh = h / 2;
  // The four corners first (body.particles[0..3] stay the corners: bodyAngle reads them).
  const cornerOffsets = [
    [-hw, -hh],
    [hw, -hh],
    [hw, hh],
    [-hw, hh],
  ];
  const place = ([lx, ly]) => {
    // A small radius (2): the corner is the box's drawn corner, and a rolling ball
    // crosses it as a 2 px bump, not a 5 px wall that stops it cold.
    const p = createParticle(cx + lx * c - ly * s, cy + lx * s + ly * c, inv, 2);
    engine.particles.push(p);
    return p;
  };
  const corners = cornerOffsets.map(place);
  // Edge particles along each side, spaced ~24 px: a ball rolling on a box is held by
  // the edge, not just by its corners — without these it sinks between the corners
  // and falls straight through the box.
  const ring = [corners[0]];
  for (let e = 0; e < 4; e += 1) {
    const a = cornerOffsets[e];
    const b = cornerOffsets[(e + 1) % 4];
    const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
    const steps = Math.max(1, Math.round(len / 20));
    for (let i = 1; i < steps; i += 1) {
      const t = i / steps;
      ring.push(place([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]));
    }
    ring.push(corners[(e + 1) % 4]);
  }
  const cons = [];
  const link = (a, b, stiff = 1) => {
    const con = createConstraint(a, b, stiff);
    engine.constraints.push(con);
    cons.push(con);
    return con;
  };
  // The perimeter chain, then the two diagonals that keep the box rigid.
  for (let i = 0; i < ring.length - 1; i += 1) link(ring[i], ring[i + 1]);
  link(corners[0], corners[2]);
  link(corners[1], corners[3]);
  // A hub particle at the centre, spoked to every perimeter particle: without these
  // the edge particles sag like a rope and a ball rolling on the box stalls in the dip.
  const hub = createParticle(cx, cy, inv, 0);
  engine.particles.push(hub);
  for (const p of ring.slice(0, -1)) link(hub, p);
  const all = [...corners, ...ring.slice(1, -1).filter((p) => !corners.includes(p)), hub];
  return { id: nextId, kind, particles: all, constraints: cons, w, h, ...extra };
}

export function makeBlock(engine, cx, cy, angle = 0) {
  const def = PARTS.block;
  return addBox(engine, cx, cy, def.w, def.h, angle, def.density, 'block');
}

export function makePlank(engine, cx, cy, angle = 0) {
  const def = PARTS.plank;
  return addBox(engine, cx, cy, def.w, def.h, angle, def.density, 'plank');
}

function addBall(engine, cx, cy, r, density, kind, extra = {}) {
  const m = massOf(Math.PI * r * r, density);
  const p = createParticle(cx, cy, 1 / m, r);
  engine.particles.push(p);
  return { id: nextId, kind, particles: [p], constraints: [], r, ...extra };
}

export function makeBall(engine, cx, cy) {
  return addBall(engine, cx, cy, PARTS.ball.r, PARTS.ball.density, 'ball');
}

export function makeWheel(engine, cx, cy) {
  return addBall(engine, cx, cy, PARTS.wheel.r, PARTS.wheel.density, 'wheel', { spin: 0 });
}

/** A spring between two points: attaches to the nearest body particle within 46 px at
// each end, or pins itself to a fixed particle when nothing is near. Soft (stiff 0.25),
// stretchy, and it snaps past 55% strain. */
export function makeSpring(engine, x1, y1, x2, y2, findNear) {
  const a = findNear(x1, y1) ?? pinParticle(engine, x1, y1);
  const b = findNear(x2, y2) ?? pinParticle(engine, x2, y2);
  if (a === b) return null;
  const con = createConstraint(a, b, 0.25, 0.55, 'spring');
  engine.constraints.push(con);
  return { id: nextId, kind: 'spring', particles: [], constraints: [con], a, b };
}

/** A rope between two points: a sagging chain of particles, soft links that snap
// past 35% strain. Its ends attach like a spring's. */
export function makeRope(engine, x1, y1, x2, y2, findNear) {
  const a = findNear(x1, y1) ?? pinParticle(engine, x1, y1);
  const b = findNear(x2, y2) ?? pinParticle(engine, x2, y2);
  if (a === b) return null;
  const links = 6;
  const pts = [];
  for (let i = 1; i < links; i += 1) {
    const t = i / links;
    const sag = Math.sin(t * Math.PI) * 26;
    const p = createParticle(x1 + (x2 - x1) * t, y1 + (y2 - y1) * t + sag, 1 / 0.4, 3);
    engine.particles.push(p);
    pts.push(p);
  }
  const chain = [a, ...pts, b];
  const cons = [];
  for (let i = 0; i < chain.length - 1; i += 1) {
    const con = createConstraint(chain[i], chain[i + 1], 0.9, 0.35, 'rope');
    engine.constraints.push(con);
    cons.push(con);
  }
  return { id: nextId, kind: 'rope', particles: pts, constraints: cons, a, b };
}

/** A fixed anchor particle: what springs, ropes and pins hold on to. */
export function pinParticle(engine, x, y) {
  const p = createParticle(x, y, 0, 4);
  p.pinMark = true;
  engine.particles.push(p);
  return p;
}

/** Nail a body's nearest particle to the world (invMass 0) or free it again. */
export function togglePin(body, x, y) {
  let best = null;
  let bestD = Infinity;
  for (const p of body.particles) {
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestD) {
      bestD = d;
      best = p;
    }
  }
  if (!best || bestD > 60 * 60) return false;
  if (best.invMass === 0) {
    best.invMass = best.savedInv ?? 1;
    best.pinned = false;
  } else {
    best.savedInv = best.invMass;
    best.invMass = 0;
    best.pinned = true;
  }
  return true;
}

/** Remove a body from the engine: its particles, its constraints, and any constraint
// (spring, rope, axle) that touches one of its particles. */
export function removeBody(engine, body) {
  const dead = new Set(body.particles);
  engine.constraints = engine.constraints.filter((c) => !dead.has(c.a) && !dead.has(c.b) && !body.constraints.includes(c));
  engine.particles = engine.particles.filter((p) => !dead.has(p));
}

/** The centre of a body, for scoring, labels and the camera. */
export function bodyCentre(body) {
  let x = 0;
  let y = 0;
  for (const p of body.particles) {
    x += p.x;
    y += p.y;
  }
  const n = Math.max(1, body.particles.length);
  return { x: x / n, y: y / n };
}

/** The angle of a box body, from its first edge. */
export function bodyAngle(body) {
  if (body.particles.length < 2) return 0;
  const [a, b] = body.particles;
  return Math.atan2(b.y - a.y, b.x - a.x);
}
