// Ember Range (3D) — boot and the one loop: input is read every frame, the
// world advances in fixed 1/60 s steps, and the renderer paints what is
// there. The game moves between four screens: title, play, paused and game
// over. The camera rides behind Rosa in third person; the mouse (pointer
// locked) turns it, WASD moves relative to it, and the bow shoots where the
// crosshair points.
//
// ?seed=N fixes the forest. ?shot=title|hunt|prey|campfire (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.

import { BEST_KEY, CAMERA, STEP, THEME } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_HIT, EVENT_KILL, EVENT_OVER, EVENT_SHOT } from './world.js';
import {
  ACTION_BUILD_MENU, ACTION_CONFIRM, ACTION_COOK, ACTION_EAT,
  ACTION_PAUSE, ACTION_REFUEL, ACTION_SLEEP, createInput,
} from './input.js';
import { sfx, unlockAudio } from './audio.js';
import { createRenderer3D, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render3d.js';
import { drawHud2D } from './hud.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped, not replayed. */
const MAX_FRAME = 0.25;

const BUILD_KEYS = ['fire', 'shelter', 'trap', 'torch', 'arrows'];

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const hudCanvas = document.getElementById('hud');
const hudCtx = hudCanvas.getContext('2d');
const status = document.getElementById('status');
const random = createRandom(seed);
const world = createWorld(random);
const renderer3d = createRenderer3D(canvas, world, random);
// Camera yaw: the direction Rosa looks, in world (x, z) — forward is
// (sin yaw, cos yaw). North, toward the forest edge, is yaw = PI.
let yaw = Math.PI;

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
    // Storage can be off (private windows): the best run then lasts this visit only.
  }
}

/** Where the crosshair points, in sim plan coords: ten units ahead of Rosa. */
function aimPoint() {
  const p = world.state.player;
  return { x: p.x + Math.sin(yaw) * 10, y: p.y + Math.cos(yaw) * 10 };
}

function liveCamera() {
  return { yaw, distance: CAMERA.distance, height: CAMERA.height, lookAhead: CAMERA.lookAhead, lookHeight: CAMERA.lookHeight };
}

function runShot(name) {
  const scene = stageShot(name, world);
  // Cinematic exposure for this shot (ACES tone mapping, tuned per scene).
  if (renderer3d.setExposure) renderer3d.setExposure(scene.exposure ?? 1.05);
  let painted = 0;
  function paint() {
    renderer3d.draw(world.state, world, scene.camera);
    drawHud2D(hudCtx, world.state, scene.screen, scene.ui, world, scene.best, renderer3d.project);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  const ui = { buildMenu: false, buildCards: [] };
  let screen = SCREEN_TITLE;
  let best = readBest();
  let pendingBuild = null;
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and each hit.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    pendingBuild = null;
    ui.buildMenu = false;
    screen = SCREEN_PLAY;
    yaw = Math.PI;
    announce(`Playing. Day 1. Gather ${THEME.woodName.toLowerCase()} and build a ${THEME.fireName.toLowerCase()} before night.`);
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.day > best) {
      best = world.state.day;
      saveBest(best);
    }
    announce(`The coyotes got you. You survived ${world.state.day} days. Score ${world.state.score}.`);
  }

  /** The best food in the pack: a cooked meal first, then trout, pears, venison. */
  function bestFood() {
    const inv = world.state.inv;
    if (inv.cooked > 0) return 'cooked';
    if (inv.fish > 0) return 'fish';
    if (inv.berry > 0) return 'berry';
    if (inv.meat > 0) return 'meat';
    return null;
  }

  function bestRawFood() {
    const inv = world.state.inv;
    if (inv.berry > 0) return 'berry';
    if (inv.fish > 0) return 'fish';
    if (inv.meat > 0) return 'meat';
    return null;
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_CONFIRM && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) {
      unlockAudio();
      startGame();
      return;
    }
    if (screen !== SCREEN_PLAY) return;
    if (actions & ACTION_PAUSE) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
      return;
    }
    if (actions & ACTION_BUILD_MENU) {
      ui.buildMenu = !ui.buildMenu;
      pendingBuild = null;
      // The menu needs a visible cursor: leave pointer lock while it is open.
      if (ui.buildMenu && document.pointerLockElement) document.exitPointerLock();
      return;
    }
    if (actions & ACTION_EAT) {
      const food = bestFood();
      if (food) world.step(STEP, { mx: 0, my: 0, sprint: false, attack: false, shoot: false, tx: 0, ty: 0, eatKind: food });
      return;
    }
    if (actions & ACTION_COOK) {
      const raw = bestRawFood();
      if (raw) {
        world.step(STEP, { mx: 0, my: 0, sprint: false, attack: false, shoot: false, tx: 0, ty: 0, cookKind: raw });
        sfx.cook();
      }
      return;
    }
    if (actions & ACTION_SLEEP) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, attack: false, shoot: false, tx: 0, ty: 0, sleep: true });
      return;
    }
    if (actions & ACTION_REFUEL) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, attack: false, shoot: false, tx: 0, ty: 0, refuel: true });
    }
  }

  function handleMouse() {
    const slot = input.takeSlot();
    if (slot >= 0 && slot < BUILD_KEYS.length && ui.buildMenu) {
      pendingBuild = BUILD_KEYS[slot];
      return;
    }
    if (slot >= 0 && slot < 7) world.state.player.selected = slot;
    const mouse = input.mouse();
    const aim = aimPoint();
    if (ui.buildMenu) {
      for (const card of ui.buildCards) {
        if (mouse.x >= card.x && mouse.x <= card.x + card.w && mouse.y >= card.y && mouse.y <= card.y + card.h) {
          pendingBuild = card.kind;
          return;
        }
      }
      if (pendingBuild && input.takeClick()) {
        const built = world.build(pendingBuild, aim.x, aim.y);
        if (built) {
          pendingBuild = null;
          ui.buildMenu = false;
          sfx.build();
        }
        return;
      }
    }
    // A click swings the hatchet toward the crosshair (or fishes, at the creek).
    if (input.takeClick()) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, attack: true, shoot: false, tx: aim.x, ty: aim.y });
      sfx.chop();
    }
  }

  function step() {
    // Mouse look: pointer-locked movement turns the camera.
    const look = input.takeLook();
    if (look.dx !== 0) yaw -= look.dx * 0.0025;
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, sprint: false, attack: false, shoot: false, tx: 0, ty: 0 });
      return;
    }
    const move = input.move();
    // WASD relative to the camera: W walks where the camera looks.
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const rx = -Math.cos(yaw);
    const rz = Math.sin(yaw);
    const mx = fx * -move.y + rx * move.x;
    const my = fz * -move.y + rz * move.x;
    const aim = aimPoint();
    const events = world.step(STEP, {
      mx, my, sprint: input.sprint(),
      attack: input.mouseHeld(), shoot: input.shootHeld(),
      tx: aim.x, ty: aim.y,
    });
    if (events & EVENT_OVER) endGame();
    else if (events & EVENT_HIT) {
      sfx.hurt();
      announce(world.state.player.hp <= 20 ? 'Hit! Your health is low — get to the fire!' : 'A coyote bit you!');
    } else if (events & EVENT_SHOT) sfx.shoot();
    else if (events & EVENT_KILL) sfx.hit();
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    if (screen === SCREEN_PLAY) handleMouse();
    renderer3d.draw(world.state, world, liveCamera());
    drawHud2D(hudCtx, world.state, screen, ui, world, best, renderer3d.project);
  }

  // Clicking the game locks the mouse for aiming; the title and end screens
  // start on click instead.
  canvas.addEventListener('click', () => {
    if (screen === SCREEN_TITLE || screen === SCREEN_OVER) {
      unlockAudio();
      startGame();
      return;
    }
    if (screen === SCREEN_PLAY && !ui.buildMenu && !document.pointerLockElement) {
      canvas.requestPointerLock();
    }
  });

  // Leaving the tab pauses a running game rather than letting coyotes hunt unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce(`${THEME.name}. Press Space or click to start.`);
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
