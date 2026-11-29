// RUNTUH input — mouse and keyboard, with no game rules in it. The pointer is
// converted to world coordinates (the renderer owns the view transform), held
// keys give a drive direction, and one-shot presses are queued as bit flags
// and taken once by the loop, so a press between two frames is never lost.
import { WORLD } from './config.js';

export const ACTION_PAUSE = 1;
export const ACTION_TEST = 2;
export const ACTION_CLEAR = 4;
export const ACTION_FIRE = 8;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);

export function createInput(canvas, toWorld) {
  let left = false;
  let right = false;
  let actions = 0;
  let pointer = { x: WORLD.width / 2, y: WORLD.height / 2, down: false, inside: false };
  let pointerDownAt = null;
  let pointerUpAt = null;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (event.code === 'Space' || event.code === 'KeyP') {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (event.code === 'KeyT') {
      if (!event.repeat) actions |= ACTION_TEST;
    } else if (event.code === 'KeyC') {
      if (!event.repeat) actions |= ACTION_CLEAR;
    } else if (event.code === 'KeyF') {
      if (!event.repeat) actions |= ACTION_FIRE;
    } else return;
    if (event.code === 'Space') event.preventDefault();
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
    const world = toWorld(event.clientX - rect.left, event.clientY - rect.top, rect);
    pointer = { ...pointer, x: world.x, y: world.y, inside: true };
  }

  canvas.addEventListener('pointerdown', (event) => {
    updatePointer(event);
    pointer.down = true;
    pointerDownAt = { x: pointer.x, y: pointer.y };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', updatePointer);
  canvas.addEventListener('pointerup', (event) => {
    updatePointer(event);
    pointer.down = false;
    pointerUpAt = { x: pointer.x, y: pointer.y };
  });
  canvas.addEventListener('pointerleave', () => {
    pointer.inside = false;
    pointer.down = false;
  });

  return {
    /** -1 for left, 1 for right, 0 for neither or both: the vehicle drive direction. */
    drive() {
      return (right ? 1 : 0) - (left ? 1 : 0);
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Current pointer in world coordinates, with its button state. */
    pointer() {
      return pointer;
    },
    /** The point the current drag started at, or null. */
    dragStart() {
      return pointerDownAt;
    },
    /** The point the last drag ended at, taken once. */
    takeDragEnd() {
      const end = pointerUpAt;
      pointerUpAt = null;
      return end;
    },
    /** Clear a consumed drag start. */
    clearDragStart() {
      pointerDownAt = null;
    },
  };
}
