// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Materials are drawn, not flat: wood gets grain and nails, steel gets a
// highlight and rivets, wheels get spokes, ropes sag, springs zigzag. The DOM toolbar
// and top bar (index.html) carry the buttons and the score; the canvas draws the world,
// the ghost preview, the goal and the banners.

import { FIELD, FONT, PALETTE, WORLD } from './config.js';
import { bodyAngle, bodyCentre } from './parts.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_WIN = 'win';

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const fonts = new Map();

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  function text(value, x, y, size, color, align = 'left', weight = '') {
    const key = `${weight}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight} ${size}px ${FONT}`);
    context.font = fonts.get(key);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  /** Client pixels inside the canvas element to logical 1280x720 coordinates. */
  function toLogical(clientX, clientY, rectW, rectH) {
    const scale = Math.min(rectW / FIELD.width, rectH / FIELD.height);
    const ox = (rectW - FIELD.width * scale) / 2;
    const oy = (rectH - FIELD.height * scale) / 2;
    return { x: (clientX - ox) / scale, y: (clientY - oy) / scale };
  }

  function drawBackdrop() {
    const g = context.createLinearGradient(0, 0, 0, FIELD.height);
    g.addColorStop(0, PALETTE.skyTop);
    g.addColorStop(1, PALETTE.skyBottom);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // Workshop back wall: a pegboard band with faint dots, and a roof beam.
    context.fillStyle = 'rgba(0,0,0,0.18)';
    context.fillRect(0, 0, FIELD.width, 108);
    context.fillStyle = 'rgba(255,255,255,0.05)';
    for (let x = 240; x < FIELD.width; x += 48) {
      for (let y = 24; y < 96; y += 24) {
        context.beginPath();
        context.arc(x, y, 3, 0, Math.PI * 2);
        context.fill();
      }
    }
    context.fillStyle = '#171a21';
    context.fillRect(0, 108, FIELD.width, 10);
  }

  function drawGround(snap) {
    const gy = WORLD.groundY;
    // The pit, when the mode has one: a dark hole with hazard stripes on its lips.
    if (snap.gap) {
      context.fillStyle = '#0c0d12';
      context.fillRect(snap.gap.x1, gy, snap.gap.x2 - snap.gap.x1, FIELD.height - gy);
      context.fillStyle = '#0c0d12';
      context.fillRect(snap.gap.x1, gy - 4, snap.gap.x2 - snap.gap.x1, 4);
      for (const lip of [snap.gap.x1, snap.gap.x2]) {
        for (let i = 0; i < 3; i += 1) {
          context.fillStyle = i % 2 === 0 ? '#ffb703' : '#11141b';
          context.fillRect(lip - 14, gy - 26 + i * 8, 28, 8);
        }
      }
      text('THE PIT', (snap.gap.x1 + snap.gap.x2) / 2, gy + 40, 20, '#ffb703', 'center', '700 ');
    }
    context.fillStyle = PALETTE.ground;
    context.fillRect(0, gy, FIELD.width, FIELD.height - gy);
    context.fillStyle = PALETTE.groundTop;
    context.fillRect(0, gy, FIELD.width, 8);
    // Floor planks.
    context.strokeStyle = 'rgba(0,0,0,0.25)';
    context.lineWidth = 2;
    for (let x = 0; x < FIELD.width; x += 86) {
      context.beginPath();
      context.moveTo(x, gy + 8);
      context.lineTo(x, FIELD.height);
      context.stroke();
    }
    // The goal zone in Bridge Run: a green pad with a chequered flag.
    if (snap.mode === 'bridge') {
      context.fillStyle = 'rgba(87,204,153,0.25)';
      context.fillRect(960, gy - 4, 270, 4);
      context.fillStyle = PALETTE.goal;
      context.fillRect(960, gy - 120, 270, 6);
      context.fillStyle = '#2a9d8f';
      context.fillRect(960, gy - 120, 6, 120);
      for (let r = 0; r < 3; r += 1) {
        for (let c = 0; c < 4; c += 1) {
          context.fillStyle = (r + c) % 2 === 0 ? '#f2f0e9' : '#11141b';
          context.fillRect(966 + c * 12, gy - 114 + r * 12, 12, 12);
        }
      }
      text('GOAL', 1095, gy - 132, 26, PALETTE.goal, 'center', '800 ');
    }
    // The knockdown platform.
    if (snap.mode === 'knock') {
      context.fillStyle = PALETTE.platform;
      context.fillRect(980, 470, 220, 14);
      context.fillStyle = '#7a6748';
      context.fillRect(980, 470, 220, 4);
      context.fillStyle = PALETTE.platform;
      context.fillRect(984, 484, 12, WORLD.groundY - 484);
      context.fillRect(1184, 484, 12, WORLD.groundY - 484);
    }
  }

  function drawWood(body) {
    const c = bodyCentre(body);
    const angle = bodyAngle(body);
    context.save();
    context.translate(c.x, c.y);
    context.rotate(angle);
    const w = body.w;
    const h = body.h;
    const g = context.createLinearGradient(0, -h / 2, 0, h / 2);
    g.addColorStop(0, PALETTE.woodLight);
    g.addColorStop(0.5, PALETTE.wood);
    g.addColorStop(1, PALETTE.woodDark);
    context.fillStyle = g;
    context.fillRect(-w / 2, -h / 2, w, h);
    context.strokeStyle = PALETTE.woodDark;
    context.lineWidth = 3;
    context.strokeRect(-w / 2, -h / 2, w, h);
    // Grain lines along the length.
    context.strokeStyle = 'rgba(125,85,39,0.55)';
    context.lineWidth = 1.5;
    for (const off of [-h / 4, 0, h / 4]) {
      context.beginPath();
      context.moveTo(-w / 2 + 6, off);
      context.bezierCurveTo(-w / 6, off + 3, w / 6, off - 3, w / 2 - 6, off);
      context.stroke();
    }
    // Nails at the corners.
    context.fillStyle = '#3d2b16';
    for (const [nx, ny] of [[-w / 2 + 9, -h / 2 + 9], [w / 2 - 9, -h / 2 + 9], [-w / 2 + 9, h / 2 - 9], [w / 2 - 9, h / 2 - 9]]) {
      context.beginPath();
      context.arc(nx, ny, 2.5, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
  }

  function drawBall(body, wheel) {
    const p = body.particles[0];
    const r = body.r;
    const g = context.createRadialGradient(p.x - r * 0.35, p.y - r * 0.35, r * 0.1, p.x, p.y, r);
    if (wheel) {
      g.addColorStop(0, '#4a4e69');
      g.addColorStop(1, '#17181f');
    } else {
      g.addColorStop(0, '#c7d0dd');
      g.addColorStop(0.6, PALETTE.steel);
      g.addColorStop(1, PALETTE.steelDark);
    }
    context.fillStyle = g;
    context.beginPath();
    context.arc(p.x, p.y, r, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = 'rgba(0,0,0,0.4)';
    context.lineWidth = 2;
    context.stroke();
    if (wheel) {
      // Hub and spokes; the spoke angle follows the wheel's travel so it looks rolling.
      const spin = p.x * 0.045;
      context.strokeStyle = '#9aa3b2';
      context.lineWidth = 3;
      for (let i = 0; i < 4; i += 1) {
        const a = spin + (i * Math.PI) / 2;
        context.beginPath();
        context.moveTo(p.x, p.y);
        context.lineTo(p.x + Math.cos(a) * (r - 4), p.y + Math.sin(a) * (r - 4));
        context.stroke();
      }
      context.fillStyle = '#ffb703';
      context.beginPath();
      context.arc(p.x, p.y, 6, 0, Math.PI * 2);
      context.fill();
    } else {
      context.fillStyle = 'rgba(255,255,255,0.55)';
      context.beginPath();
      context.arc(p.x - r * 0.35, p.y - r * 0.4, r * 0.22, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawSpring(body) {
    const { a, b } = body;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const coils = 7;
    context.strokeStyle = '#e63946';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(a.x, a.y);
    for (let i = 1; i < coils; i += 1) {
      const t = i / coils;
      const off = (i % 2 === 0 ? 1 : -1) * 9;
      context.lineTo(a.x + dx * t + nx * off, a.y + dy * t + ny * off);
    }
    context.lineTo(b.x, b.y);
    context.stroke();
    context.fillStyle = '#ef476f';
    for (const p of [a, b]) {
      context.beginPath();
      context.arc(p.x, p.y, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRope(body) {
    const pts = [body.a, ...body.particles, body.b];
    context.strokeStyle = PALETTE.rope;
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(pts[0].x, pts[0].y);
    for (let i = 1; i < pts.length; i += 1) context.lineTo(pts[i].x, pts[i].y);
    context.stroke();
    context.fillStyle = '#8a6d3b';
    for (const p of [body.a, body.b]) {
      context.beginPath();
      context.arc(p.x, p.y, 5, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBody(body) {
    if (body.kind === 'block' || body.kind === 'plank') drawWood(body);
    else if (body.kind === 'ball') drawBall(body, false);
    else if (body.kind === 'wheel') drawBall(body, true);
    else if (body.kind === 'spring') drawSpring(body);
    else if (body.kind === 'rope') drawRope(body);
    // Pinned corners get a red nail head.
    for (const p of body.particles) {
      if (!p.pinned || p.pinMark) continue;
      context.fillStyle = '#ef476f';
      context.beginPath();
      context.arc(p.x, p.y, 6, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff';
      context.beginPath();
      context.arc(p.x, p.y, 2, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawPins(snap) {
    for (const p of snap.particles) {
      if (!p.pinMark) continue;
      context.fillStyle = '#ef476f';
      context.beginPath();
      context.arc(p.x, p.y, 7, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#fff';
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.x - 4, p.y);
      context.lineTo(p.x + 4, p.y);
      context.moveTo(p.x, p.y - 4);
      context.lineTo(p.x, p.y + 4);
      context.stroke();
    }
  }

  function drawFx(snap) {
    for (const f of snap.fx) {
      context.globalAlpha = Math.max(0, f.life / f.maxLife);
      context.fillStyle = f.color;
      context.fillRect(f.x - f.size / 2, f.y - f.size / 2, f.size, f.size);
    }
    context.globalAlpha = 1;
  }

  function drawGhost(ui) {
    const ghost = ui.ghost;
    if (!ghost) return;
    context.save();
    context.globalAlpha = 0.55;
    if (ghost.kind === 'block' || ghost.kind === 'plank') {
      const w = ghost.kind === 'block' ? 64 : 150;
      const h = ghost.kind === 'block' ? 64 : 18;
      context.translate(ghost.x, ghost.y);
      context.rotate(ghost.angle);
      context.fillStyle = PALETTE.woodLight;
      context.fillRect(-w / 2, -h / 2, w, h);
      context.strokeStyle = ghost.valid ? '#57cc99' : '#ef476f';
      context.lineWidth = 3;
      context.strokeRect(-w / 2, -h / 2, w, h);
    } else if (ghost.kind === 'ball' || ghost.kind === 'wheel') {
      context.fillStyle = ghost.kind === 'wheel' ? PALETTE.rubber : PALETTE.steel;
      context.beginPath();
      context.arc(ghost.x, ghost.y, ghost.kind === 'wheel' ? 27 : 22, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = ghost.valid ? '#57cc99' : '#ef476f';
      context.lineWidth = 3;
      context.stroke();
    } else if (ghost.kind === 'spring' || ghost.kind === 'rope') {
      context.strokeStyle = ghost.kind === 'spring' ? '#e63946' : PALETTE.rope;
      context.lineWidth = 3;
      context.setLineDash([8, 6]);
      context.beginPath();
      context.moveTo(ghost.x1, ghost.y1);
      context.lineTo(ghost.x2, ghost.y2);
      context.stroke();
      context.setLineDash([]);
    }
    context.restore();
    // Grid snap dots near the ghost, faint.
    if (ui.snap && ghost.x !== undefined) {
      context.fillStyle = 'rgba(255,255,255,0.25)';
      context.beginPath();
      context.arc(ghost.x, ghost.y, 3, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawBanner(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 32 + 64;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(17,20,27,0.82)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = accent;
    context.lineWidth = 4;
    context.strokeRect(x, y, width, height);
    text(title, FIELD.width / 2, y + 62, 44, PALETTE.text, 'center', '800 ');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 108 + i * 32, 21, PALETTE.muted, 'center');
    });
    text(prompt, FIELD.width / 2, y + height - 28, 22, accent, 'center', '700 ');
  }

  const TITLE_LINES = [
    'Build with blocks, planks, wheels, springs and ropes.',
    'Free Play is open sand. Bridge Run: get the ball to the GOAL.',
    'Knockdown: drop cannon balls and topple the tower.',
    'Drag parts to throw them. R rotates, G snaps to grid, Q shakes the world.',
  ];

  /** Paint one frame: the world, the ghost, then a banner for the screen the game is on. */
  function draw(snap, screen, ui) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    const shake = snap.quake > 0 ? (Math.random() - 0.5) * 8 * snap.quake : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + shake * view.scale, view.y);
    drawBackdrop();
    drawGround(snap);
    for (const body of snap.bodies) drawBody(body);
    drawPins(snap);
    drawFx(snap);
    drawGhost(ui);
    if (screen === SCREEN_TITLE) {
      drawBanner('TUMBLEWORKS', TITLE_LINES, 'Click anywhere to start building', PALETTE.accent);
    } else if (screen === SCREEN_PAUSED) {
      drawBanner('Paused', ['The physics waits for you.'], 'Press P or click to resume', PALETTE.muted);
    } else if (screen === SCREEN_WIN) {
      drawBanner('Challenge complete!', [snap.winText, `Score ${snap.score}  ·  ${snap.partsUsed} parts used`], 'Press Space for free play, or keep building', PALETTE.goal);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, toLogical };
}
