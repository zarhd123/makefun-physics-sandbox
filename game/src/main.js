// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The DOM toolbar (index.html) owns the part buttons and the mode tabs; this file
// wires them to the world, owns the ghost preview and the grab-drag, and plays sounds.
//
// ?seed=N fixes the random stream. ?shot=cover|vehicle|build|chaos (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY, FIELD, GRID, PARTS, STEP, WORLD } from './config.js';
import { createAudio } from './audio.js';
import { createWorld, dropCannonBall, eraseAt, findBodyAt, findNearParticle, pinAt, quake, runCargo, setGravity, setMode, snapshot, spawnLink, spawnPart, stepWorld, takeEvents, MODE_BRIDGE, MODE_FREE, MODE_KNOCK, EVENT_BREAK, EVENT_WIN, EVENT_SCORE } from './world.js';
import { ACTION_CONFIRM, ACTION_PAUSE, ACTION_QUAKE, ACTION_ROTATE, ACTION_SNAP, createInput } from './input.js';
import { createRenderer, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;
const TOOL_KEYS = { Digit1: 'move', Digit2: 'block', Digit3: 'plank', Digit4: 'ball', Digit5: 'wheel', Digit6: 'spring', Digit7: 'rope', Digit8: 'pin', Digit9: 'erase' };

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : 7;

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const messageEl = document.getElementById('message');
const state = createWorld(seed);
const renderer = createRenderer(canvas);
const audio = createAudio();

// ---- toolbar and top bar ----
const toolButtons = [...document.querySelectorAll('.tool')];
const modeTabs = [...document.querySelectorAll('.tab')];
const hudScore = document.getElementById('hud-score');
const hudParts = document.getElementById('hud-parts');
const hudGoal = document.getElementById('hud-goal');
const btnRun = document.getElementById('btn-run');
const btnQuake = document.getElementById('btn-quake');
const btnGravity = document.getElementById('btn-gravity');
const btnClear = document.getElementById('btn-clear');
const btnReset = document.getElementById('btn-reset');
const btnSound = document.getElementById('btn-sound');

const ui = {
  tool: 'move',
  angle: 0,
  snap: true,
  ghost: null,
  linkStart: null,
  grabbed: null,
};

function setTool(tool) {
  ui.tool = tool;
  ui.linkStart = null;
  for (const b of toolButtons) b.classList.toggle('active', b.dataset.tool === tool);
  audio.click();
}

function setModeTab(mode) {
  for (const t of modeTabs) t.classList.toggle('active', t.dataset.mode === mode);
}

function refreshHud() {
  const snap = snapshot(state);
  hudScore.textContent = String(snap.score);
  hudParts.textContent = String(snap.partsUsed);
  if (snap.mode === MODE_BRIDGE) {
    hudGoal.textContent = snap.cargoState === 'won' ? 'GOAL REACHED' : snap.cargoState === 'rolling' ? 'Ball rolling…' : 'Get the ball to the GOAL';
  } else if (snap.mode === MODE_KNOCK) {
    hudGoal.textContent = snap.won ? 'TOWER DOWN!' : `${snap.knockFallen}/${snap.knockTarget} down · ${snap.ballsLeft} balls left`;
  } else {
    hudGoal.textContent = '';
  }
  btnRun.disabled = snap.mode !== MODE_BRIDGE;
  btnRun.style.opacity = snap.mode === MODE_BRIDGE ? '1' : '0.45';
  for (const span of document.querySelectorAll('[data-count]')) {
    const kind = span.dataset.count;
    span.textContent = snap.budget && snap.budget[kind] !== undefined ? `×${snap.budget[kind]}` : '';
  }
  for (const b of toolButtons) {
    const kind = b.dataset.tool;
    b.disabled = Boolean(snap.budget && snap.budget[kind] !== undefined && snap.budget[kind] <= 0);
  }
  messageEl.textContent = snap.won ? snap.winText : snap.message;
}

for (const b of toolButtons) b.addEventListener('click', () => { audio.unlock(); setTool(b.dataset.tool); });
for (const t of modeTabs) {
  t.addEventListener('click', () => {
    audio.unlock();
    setMode(state, t.dataset.mode);
    setModeTab(t.dataset.mode);
    setGravity(state, true);
    btnGravity.textContent = 'Gravity: On';
    refreshHud();
  });
}
btnRun.addEventListener('click', () => { audio.unlock(); runCargo(state); refreshHud(); });
btnQuake.addEventListener('click', () => { audio.unlock(); quake(state); });
btnGravity.addEventListener('click', () => {
  audio.unlock();
  const on = state.engine.gravity === 0;
  setGravity(state, on);
  btnGravity.textContent = on ? 'Gravity: On' : 'Gravity: Off';
});
btnClear.addEventListener('click', () => {
  audio.unlock();
  setMode(state, state.mode);
  setGravity(state, true);
  btnGravity.textContent = 'Gravity: On';
  refreshHud();
});
btnReset.addEventListener('click', () => {
  audio.unlock();
  setMode(state, state.mode);
  setGravity(state, true);
  btnGravity.textContent = 'Gravity: On';
  refreshHud();
});
btnSound.addEventListener('click', () => {
  audio.unlock();
  const muted = audio.toggleMute();
  btnSound.textContent = muted ? 'Sound: Off' : 'Sound: On';
});
window.addEventListener('keydown', (event) => {
  if (TOOL_KEYS[event.code]) setTool(TOOL_KEYS[event.code]);
});

// ---- pointer: place, link, grab, erase, pin ----
const input = createInput(canvas, (x, y) => renderer.toLogical(x, y, canvas.getBoundingClientRect().width, canvas.getBoundingClientRect().height));

function snapCoord(v) {
  return ui.snap ? Math.round(v / GRID) * GRID : v;
}

function pointerPos() {
  return { x: snapCoord(input.pointer.x), y: snapCoord(input.pointer.y) };
}

input.onDown((x, y) => {
  audio.unlock();
  const pos = pointerPos();
  if (ui.tool === 'move') {
    if (state.mode === MODE_KNOCK && !findBodyAt(state, pos.x, pos.y, 40)) {
      if (dropCannonBall(state, pos.x, pos.y)) audio.place();
      refreshHud();
      return;
    }
    const p = findNearParticle(state, pos.x, pos.y, 44);
    if (p && p.invMass > 0) ui.grabbed = p;
    return;
  }
  if (ui.tool === 'erase') {
    if (eraseAt(state, pos.x, pos.y)) audio.click();
    refreshHud();
    return;
  }
  if (ui.tool === 'pin') {
    if (pinAt(state, pos.x, pos.y)) audio.click();
    refreshHud();
    return;
  }
  if (ui.tool === 'spring' || ui.tool === 'rope') {
    ui.linkStart = pos;
    return;
  }
  // A part tool: place it at the pointer.
  const body = spawnPart(state, ui.tool, pos.x, pos.y, ui.angle);
  if (body) audio.place();
  refreshHud();
});

input.onUp((x, y) => {
  ui.grabbed = null;
  if (!ui.linkStart) return;
  const end = pointerPos();
  const dist = Math.hypot(end.x - ui.linkStart.x, end.y - ui.linkStart.y);
  if (dist > 30) {
    const body = spawnLink(state, ui.tool, ui.linkStart.x, ui.linkStart.y, end.x, end.y);
    if (body) audio.place();
    else audio.click();
  }
  ui.linkStart = null;
  refreshHud();
});

function updateGhost() {
  const p = input.pointer;
  if (p.x < WORLD.x || p.x > WORLD.x + WORLD.width || p.y < 0 || p.y > FIELD.height) {
    ui.ghost = null;
    return;
  }
  const pos = pointerPos();
  const valid = pos.x > WORLD.x + 10 && pos.x < WORLD.x + WORLD.width - 10 && pos.y > 10 && pos.y < WORLD.groundY - 4;
  if (ui.tool === 'spring' || ui.tool === 'rope') {
    if (ui.linkStart) ui.ghost = { kind: ui.tool, x1: ui.linkStart.x, y1: ui.linkStart.y, x2: pos.x, y2: pos.y };
    else ui.ghost = null;
    return;
  }
  if (ui.tool === 'move' || ui.tool === 'erase' || ui.tool === 'pin') {
    ui.ghost = null;
    return;
  }
  ui.ghost = { kind: ui.tool, x: pos.x, y: pos.y, angle: ui.angle, valid };
}

// ---- the game loop ----
function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, state);
  setModeTab(scene.mode);
  refreshHud();
  let painted = 0;
  function paint() {
    renderer.draw(snapshot(state), scene.screen, ui);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();
  let lastThud = 0;

  // Throttled impact sounds: the world already bursts dust on hard hits; this adds the thud.
  const onImpact = state.engine.onImpact;
  state.engine.onImpact = (x, y, speed) => {
    onImpact(x, y, speed);
    const now = performance.now();
    if (speed > 12 && now - lastThud > 120) {
      lastThud = now;
      audio.thud(speed);
    }
  };

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    screen = SCREEN_PLAY;
    announce('Playing. Build with the toolbar.');
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_ROTATE) ui.angle = (ui.angle + Math.PI / 12) % (Math.PI * 2);
    if (actions & ACTION_SNAP) {
      ui.snap = !ui.snap;
      state.message = ui.snap ? 'Grid snap on.' : 'Grid snap off — free placement.';
    }
    if (actions & ACTION_QUAKE) quake(state);
    if (actions & ACTION_CONFIRM) {
      if (screen === SCREEN_TITLE) startGame();
      else if (screen === SCREEN_WIN) {
        setMode(state, MODE_FREE);
        setModeTab(MODE_FREE);
        screen = SCREEN_PLAY;
        refreshHud();
      }
    } else if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function step() {
    state.motor = input.direction();
    // The grab-drag: pull the grabbed particle toward the pointer, keeping its
    // velocity so letting go throws the part.
    if (ui.grabbed) {
      const p = ui.grabbed;
      const dx = input.pointer.x - p.x;
      const dy = input.pointer.y - p.y;
      p.px = p.x - dx * 0.35;
      p.py = p.y - dy * 0.35;
    }
    stepWorld(state, STEP);
    const events = takeEvents(state);
    if (events & EVENT_BREAK) audio.snap();
    if (events & EVENT_SCORE) audio.click();
    if (events & EVENT_WIN) {
      audio.win();
      screen = SCREEN_WIN;
      if (state.score > best) {
        best = state.score;
        saveBest(best);
      }
      announce(`Challenge complete. ${state.winText}`);
    }
    refreshHud();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE) {
      // The title screen's backdrop simmers: the starter tower settles, balls roll.
      while (accumulator >= STEP) {
        stepWorld(state, STEP);
        accumulator -= STEP;
      }
    } else if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    updateGhost();
    renderer.draw(snapshot(state), screen, ui);
  }

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  canvas.addEventListener('pointerdown', () => {
    if (screen === SCREEN_TITLE) startGame();
    else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
  });

  refreshHud();
  announce('Tumbleworks. Click to start building.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
