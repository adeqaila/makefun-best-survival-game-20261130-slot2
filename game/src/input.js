// Ember Range — keyboard and mouse: WASD to move through the forest, the mouse to aim
// the bow, clicks to swing the hatchet and loose arrows. One object, read once
// a frame, then cleared, so no press is ever read twice.

export const ACTION_CONFIRM = 1;
export const ACTION_BUILD_MENU = 2;
export const ACTION_EAT = 4;
export const ACTION_COOK = 8;
export const ACTION_SLEEP = 16;
export const ACTION_REFUEL = 32;
export const ACTION_PAUSE = 64;

export function createInput(canvas) {
  const keys = new Set();
  const mouse = { x: 0, y: 0, held: false, clicked: false, rightHeld: false };
  const look = { dx: 0, dy: 0 };
  let actions = 0;
  let slot = -1;

  const KEY_ACTIONS = {
    ' ': ACTION_CONFIRM,
    Enter: ACTION_CONFIRM,
    b: ACTION_BUILD_MENU, B: ACTION_BUILD_MENU,
    f: ACTION_EAT, F: ACTION_EAT,
    c: ACTION_COOK, C: ACTION_COOK,
    e: ACTION_SLEEP, E: ACTION_SLEEP,
    r: ACTION_REFUEL, R: ACTION_REFUEL,
    p: ACTION_PAUSE, P: ACTION_PAUSE,
    Escape: ACTION_PAUSE,
  };

  function keyDown(event) {
    if (event.repeat) return;
    keys.add(event.key.length === 1 ? event.key.toLowerCase() : event.key);
    const action = KEY_ACTIONS[event.key];
    if (action) {
      actions |= action;
      event.preventDefault();
    }
    if (event.key >= '1' && event.key <= '7') slot = Number(event.key) - 1;
  }

  function keyUp(event) {
    keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key);
  }

  function mouseMove(event) {
    const rect = canvas.getBoundingClientRect();
    mouse.x = ((event.clientX - rect.left) / rect.width) * 1280;
    mouse.y = ((event.clientY - rect.top) / rect.height) * 720;
    // Pointer-locked movement turns the third-person camera.
    if (document.pointerLockElement === canvas) {
      look.dx += event.movementX || 0;
      look.dy += event.movementY || 0;
    }
  }

  function mouseDown(event) {
    mouseMove(event);
    if (event.button === 0) {
      mouse.held = true;
      mouse.clicked = true;
    } else if (event.button === 2) {
      mouse.rightHeld = true;
    }
    event.preventDefault();
  }

  function mouseUp(event) {
    if (event.button === 0) mouse.held = false;
    else if (event.button === 2) mouse.rightHeld = false;
  }

  window.addEventListener('keydown', keyDown);
  window.addEventListener('keyup', keyUp);
  canvas.addEventListener('mousemove', mouseMove);
  canvas.addEventListener('mousedown', mouseDown);
  window.addEventListener('mouseup', mouseUp);
  canvas.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    move() {
      let x = 0;
      let y = 0;
      if (keys.has('a') || keys.has('arrowleft')) x -= 1;
      if (keys.has('d') || keys.has('arrowright')) x += 1;
      if (keys.has('w') || keys.has('arrowup')) y -= 1;
      if (keys.has('s') || keys.has('arrowdown')) y += 1;
      return { x, y };
    },
    sprint() {
      return keys.has('shift');
    },
    mouse() {
      return { x: mouse.x, y: mouse.y };
    },
    mouseHeld() {
      return mouse.held;
    },
    takeLook() {
      const taken = { dx: look.dx, dy: look.dy };
      look.dx = 0;
      look.dy = 0;
      return taken;
    },
    shootHeld() {
      return mouse.rightHeld || keys.has(' ');
    },
    takeClick() {
      const clicked = mouse.clicked;
      mouse.clicked = false;
      return clicked;
    },
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    takeSlot() {
      const taken = slot;
      slot = -1;
      return taken;
    },
  };
}
