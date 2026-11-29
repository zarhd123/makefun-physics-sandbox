// Keyboard and pointer input for the sandbox. The canvas reports pointer events in
// logical 1280x720 coordinates (the renderer owns the scale); the DOM toolbar owns
// its own clicks. One-shot key presses are queued as bit flags and taken once by the
// loop, so a press between two frames is never lost and never counted twice.
//
// Pointer model: with a part tool active, a click places the part (drag for spring /
// rope, which need two ends); with Grab, a drag pulls the nearest particle; with
// Eraser or Pin, a click acts on the body under the cursor. R rotates the ghost,
// G toggles grid snap, Space pauses, Q shakes the world.

import { FIELD } from './config.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_ROTATE = 4;
export const ACTION_SNAP = 8;
export const ACTION_QUAKE = 16;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);

export function createInput(canvas, toLogical) {
  let left = false;
  let right = false;
  let actions = 0;
  const pointer = {
    x: 0,
    y: 0,
    down: false,
    downX: 0,
    downY: 0,
    moved: false,
  };
  const downHandlers = [];
  const upHandlers = [];
  const moveHandlers = [];

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyR') {
      if (!event.repeat) actions |= ACTION_ROTATE;
    } else if (event.code === 'KeyG') {
      if (!event.repeat) actions |= ACTION_SNAP;
    } else if (event.code === 'KeyQ') {
      if (!event.repeat) actions |= ACTION_QUAKE;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
  });
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    pointer.down = false;
  });

  function updatePointer(event) {
    const rect = canvas.getBoundingClientRect();
    const pos = toLogical(event.clientX - rect.left, event.clientY - rect.top, rect.width, rect.height);
    pointer.x = pos.x;
    pointer.y = pos.y;
    return pos;
  }

  canvas.addEventListener('pointerdown', (event) => {
    event.preventDefault();
    canvas.setPointerCapture(event.pointerId);
    const pos = updatePointer(event);
    pointer.down = true;
    pointer.downX = pos.x;
    pointer.downY = pos.y;
    pointer.moved = false;
    for (const h of downHandlers) h(pos.x, pos.y, event);
  });
  canvas.addEventListener('pointermove', (event) => {
    const pos = updatePointer(event);
    if (pointer.down && Math.hypot(pos.x - pointer.downX, pos.y - pointer.downY) > 6) pointer.moved = true;
    for (const h of moveHandlers) h(pos.x, pos.y, pointer.down);
  });
  canvas.addEventListener('pointerup', (event) => {
    const pos = updatePointer(event);
    pointer.down = false;
    for (const h of upHandlers) h(pos.x, pos.y, pointer.moved);
  });
  canvas.addEventListener('pointercancel', () => {
    pointer.down = false;
  });

  return {
    pointer,
    /** -1 for left, 1 for right, 0 for neither or both. */
    direction() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    onDown(handler) {
      downHandlers.push(handler);
    },
    onUp(handler) {
      upHandlers.push(handler);
    },
    onMove(handler) {
      moveHandlers.push(handler);
    },
  };
}

export { FIELD };
