// The physics engine: verlet particles joined by distance constraints, solved against
// static ground segments. A body is a set of particles plus constraints: a box is four
// corners with edge and diagonal rods (rigid), a ball or wheel is one particle with a
// radius, a spring is a soft constraint that stretches and can snap, a rope is a chain
// of particles. No library: every line here is the game's own.
//
// A particle: { x, y, px, py, invMass, r, pinned }
// A constraint: { a, b, rest, stiff, breakStrain, kind, broken }
// A segment: { x1, y1, x2, y2 } — static ground, walls, platforms.

import { AIR_DAMPING, GRAVITY, GROUND_FRICTION, ITERATIONS, RESTITUTION, SUBSTEPS, WORLD } from './config.js';

export function createParticle(x, y, invMass, r = 0) {
  return { x, y, px: x, py: y, invMass, r, pinned: invMass === 0 };
}

export function createConstraint(a, b, stiff = 1, breakStrain = 0, kind = 'rod') {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return { a, b, rest: Math.hypot(dx, dy) || 1, stiff, breakStrain, kind, broken: false };
}

export function createEngine() {
  return {
    particles: [],
    constraints: [],
    segments: [],
    gravity: GRAVITY,
    onBreak: null, // (constraint, x, y) => void — the world hooks sound and particles here
    onImpact: null, // (x, y, speed) => void — hard hits hook sound and dust here
  };
}

export function addSegment(engine, x1, y1, x2, y2) {
  engine.segments.push({ x1, y1, x2, y2 });
}

function integrate(engine, dt) {
  const g = engine.gravity * dt * dt;
  for (const p of engine.particles) {
    if (p.invMass === 0) {
      p.px = p.x;
      p.py = p.y;
      continue;
    }
    const vx = (p.x - p.px) * AIR_DAMPING;
    const vy = (p.y - p.py) * AIR_DAMPING;
    p.px = p.x;
    p.py = p.y;
    p.x += vx;
    p.y += vy + g;
  }
}

function solveConstraint(c) {
  if (c.broken) return 0;
  const { a, b } = c;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dist = Math.hypot(dx, dy);
  if (dist === 0) return 0;
  const strain = (dist - c.rest) / c.rest;
  if (c.breakStrain > 0 && Math.abs(strain) > c.breakStrain) {
    c.broken = true;
    return strain;
  }
  const diff = ((dist - c.rest) / dist) * c.stiff;
  const w = a.invMass + b.invMass;
  if (w === 0) return 0;
  const aw = a.invMass / w;
  const bw = b.invMass / w;
  a.x += dx * diff * aw;
  a.y += dy * diff * aw;
  b.x -= dx * diff * bw;
  b.y -= dy * diff * bw;
  return 0;
}

/** Where the segment a→b meets the segment c→d, or null; t and u are the positions along each. */
function segmentCross(ax, ay, bx, by, cx, cy, dx, dy) {
  const rx = bx - ax;
  const ry = by - ay;
  const sx = dx - cx;
  const sy = dy - cy;
  const den = rx * sy - ry * sx;
  if (den === 0) return null;
  const t = ((cx - ax) * sy - (cy - ay) * sx) / den;
  const u = ((cx - ax) * ry - (cy - ay) * rx) / den;
  if (t < 0 || t > 1 || u < 0 || u > 1) return null;
  return { t, u };
}

/** Push a particle out of a segment (ground, wall, platform) and report the hit speed. */
function collideSegment(p, s) {
  const dx = s.x2 - s.x1;
  const dy = s.y2 - s.y1;
  const len2 = dx * dx + dy * dy;
  let t = len2 === 0 ? 0 : ((p.x - s.x1) * dx + (p.y - s.y1) * dy) / len2;
  t = Math.max(0, Math.min(1, t));
  const cx = s.x1 + dx * t;
  const cy = s.y1 + dy * t;
  let ox = p.x - cx;
  let oy = p.y - cy;
  let dist = Math.hypot(ox, oy);
  const minDist = p.r;
  if (dist < minDist) {
    if (dist === 0) {
      // Particle exactly on the segment: push up along the segment normal.
      ox = -dy;
      oy = dx;
      dist = Math.hypot(ox, oy) || 1;
      ox /= dist;
      oy /= dist;
      dist = 0;
    } else {
      ox /= dist;
      oy /= dist;
    }
    const push = minDist - dist;
    const impact = Math.hypot(p.x - p.px, p.y - p.py);
    p.x += ox * push;
    p.y += oy * push;
    // Kill the velocity into the surface, keep the slide along it (friction on the ground).
    const vx = p.x - p.px;
    const vy = p.y - p.py;
    const vn = vx * ox + vy * oy;
    if (vn < 0) {
      p.px = p.x - (vx - ox * vn * (1 + RESTITUTION)) * GROUND_FRICTION;
      p.py = p.y - (vy - oy * vn * (1 + RESTITUTION));
      if (Math.abs(oy) > 0.7) p.px = p.x - (vx - ox * vn) * GROUND_FRICTION;
    }
    return impact;
  }
  // Swept: a fast particle can cross the whole segment in one substep (its radius is
  // only 2 px now), ending up past it with no overlap to catch. If this substep's
  // path crossed the segment, put it back on the side it came from.
  const hit = segmentCross(p.px, p.py, p.x, p.y, s.x1, s.y1, s.x2, s.y2);
  if (!hit) return 0;
  const ix = p.px + (p.x - p.px) * hit.t;
  const iy = p.py + (p.y - p.py) * hit.t;
  let nx = -dy;
  let ny = dx;
  const nl = Math.hypot(nx, ny) || 1;
  nx /= nl;
  ny /= nl;
  if ((p.px - ix) * nx + (p.py - iy) * ny < 0) {
    nx = -nx;
    ny = -ny;
  }
  const impact = Math.hypot(p.x - p.px, p.y - p.py);
  p.x = ix + nx * p.r;
  p.y = iy + ny * p.r;
  const vx = p.x - p.px;
  const vy = p.y - p.py;
  const vn = vx * nx + vy * ny;
  if (vn < 0) {
    p.px = p.x - (vx - nx * vn * (1 + RESTITUTION)) * GROUND_FRICTION;
    p.py = p.y - (vy - ny * vn * (1 + RESTITUTION));
    if (Math.abs(ny) > 0.7) p.px = p.x - (vx - nx * vn) * GROUND_FRICTION;
  }
  return impact;
}

function collideParticles(engine) {
  const ps = engine.particles;
  for (let i = 0; i < ps.length; i += 1) {
    const a = ps[i];
    if (a.r === 0) continue;
    for (let j = i + 1; j < ps.length; j += 1) {
      const b = ps[j];
      if (b.r === 0) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const min = a.r + b.r;
      const d2 = dx * dx + dy * dy;
      if (d2 >= min * min || d2 === 0) continue;
      const d = Math.sqrt(d2);
      const push = (min - d) / d;
      const w = a.invMass + b.invMass;
      if (w === 0) continue;
      const aw = a.invMass / w;
      const bw = b.invMass / w;
      a.x -= dx * push * aw;
      a.y -= dy * push * aw;
      b.x += dx * push * bw;
      b.y += dy * push * bw;
    }
  }
}

function collideWorld(engine) {
  const { x, y, width, height } = WORLD;
  for (const p of engine.particles) {
    if (p.invMass === 0) continue;
    // World bounds: left wall, right wall, ceiling; the floor is a segment, not a bound.
    if (p.x - p.r < x) {
      p.x = x + p.r;
      p.px = p.x + (p.x - p.px) * 0.4;
    }
    if (p.x + p.r > x + width) {
      p.x = x + width - p.r;
      p.px = p.x + (p.x - p.px) * 0.4;
    }
    if (p.y - p.r < y) {
      p.y = y + p.r;
      p.py = p.y + (p.y - p.py) * 0.4;
    }
    if (p.y > y + height + 400) {
      // Fell out of the world (into the pit in Bridge Run): park it below, dead still.
      p.y = y + height + 400;
      p.py = p.y;
      p.px = p.x;
    }
    for (const s of engine.segments) {
      const impact = collideSegment(p, s);
      if (impact > 9 && engine.onImpact) engine.onImpact(p.x, p.y, impact);
    }
  }
  collideParticles(engine);
}

/** Advance the engine one fixed step, in SUBSTEPS substeps for stability. */
export function stepEngine(engine, dt) {
  const sub = dt / SUBSTEPS;
  for (let s = 0; s < SUBSTEPS; s += 1) {
    integrate(engine, sub);
    for (let i = 0; i < ITERATIONS; i += 1) {
      for (const c of engine.constraints) {
        const strain = solveConstraint(c);
        if (c.broken && strain !== 0 && engine.onBreak) {
          engine.onBreak(c, (c.a.x + c.b.x) / 2, (c.a.y + c.b.y) / 2, strain);
        }
      }
    }
    // Drop broken constraints so they stop being solved.
    if (engine.constraints.some((c) => c.broken)) {
      engine.constraints = engine.constraints.filter((c) => !c.broken);
    }
    collideWorld(engine);
  }
}

/** The speed of a particle in px/s, from its last two positions. */
export function particleSpeed(p, dt) {
  return Math.hypot(p.x - p.px, p.y - p.py) / dt;
}
