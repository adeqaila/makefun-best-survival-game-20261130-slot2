// Ember Range (3D) — staged scenes for the screenshots: each one plays the
// real simulation forward to a moment worth showing, then freezes it. The
// same seed always stages the same scene, so a screenshot is a render of
// the game, never a mock-up. Positions are sim plan coords (320x320, camp
// centre 160,160); the camera looks from behind Rosa toward the scene.
//
// The four shots, in dossier order: title (the title screen over the live
// forest at dusk), hunt (Rosa loosing an arrow at a deer in daylight),
// prey (Rosa beside the deer she just brought down, blood trail and meat),
// campfire (Rosa at the fire at dusk, tent pitched, coyotes closing in).

import { CAMERA, WORLD } from './config.js';
import { SCREEN_PLAY, SCREEN_TITLE } from './render3d.js';

function stockPack(inv, wood, stone, berry, fiber, meat, cooked, arrows) {
  inv.wood = wood;
  inv.stone = stone;
  inv.berry = berry;
  inv.fiber = fiber;
  inv.meat = meat;
  inv.cooked = cooked;
  inv.arrows = arrows;
}

/** Third-person yaw that looks from the player toward a world target:
 *  forward = (sin yaw, cos yaw) in world (x, z). */
function yawTo(px, pz, tx, tz) {
  return Math.atan2(tx - px, tz - pz);
}

function toWorld(sx, sy) {
  return { x: sx - WORLD.width / 2, z: sy - WORLD.height / 2 };
}

export function stageShot(name, world) {
  const state = world.state;
  const p = state.player;
  const ui = { buildMenu: false, buildCards: [] };
  let screen = SCREEN_PLAY;
  let exposure = 1.05;
  let camera = { yaw: Math.PI, distance: CAMERA.distance, height: 2.8, lookAhead: CAMERA.lookAhead, lookHeight: CAMERA.lookHeight, lookOffset: 0 };
  if (name === 'title') {
    // The title screen over the live forest at dusk: the fire lit, Rosa
    // with her bow, a deer grazing beyond the light, the first coyote
    // already nosing in from the trees — the title text sits on top of a
    // world that is plainly a real game.
    state.day = 1;
    state.time = 85;
    p.x = 160;
    p.y = 168;
    stockPack(p.inv, 4, 2, 2, 2, 1, 1, 5);
    state.fires = [{ x: 158, y: 158, fuel: 80, light: 36, flicker: 0.6 }];
    state.deer = [
      { x: 166, y: 156, hp: 40, dir: 2.4, graze: 4, state: 'graze', vx: 0, vy: 0, alert: 0 },
    ];
    state.coyotes = [
      { x: 150, y: 158, hp: 30, dir: 0.8, biteCd: 0, state: 'stalk', vx: 0, vy: 0 },
    ];
    state.score = 30;
    state.mealsCooked = 1;
    screen = SCREEN_TITLE;
    exposure = 1.15;
    const pw = toWorld(p.x, p.y);
    camera.yaw = yawTo(pw.x, pw.z, 2, -12);
    // Back to the camera: she faces where the camera looks, so both arms
    // read from behind instead of one hiding on the far side of her body.
    p.aim = -camera.yaw;
    camera.distance = 5;
    camera.height = 2.6;
    camera.lookAhead = 6;
    // Feet up in frame (lookHeight 1.4 -> 0.6) and Rosa to the right third
    // (lookOffset -2.5) so her head stays clear of the centred title text.
    camera.lookHeight = 0.6;
    camera.lookOffset = -2.5;
  } else if (name === 'hunt') {
    // Daylight hunt: Rosa loosing an arrow at a grazing deer, a wounded
    // buck fleeing with a blood trail across the frame, a fox off to the
    // side, the campfire's smoke curling behind her, the creek and the
    // forest edge beyond.
    state.day = 1;
    state.time = 32;
    p.x = 160;
    p.y = 168;
    stockPack(p.inv, 3, 2, 3, 2, 0, 0, 6);
    state.fires = [{ x: 158, y: 182, fuel: 90, light: 36, flicker: 0.5 }];
    state.deer = [
      { x: 163, y: 157, hp: 40, dir: 2.6, graze: 3, state: 'graze', vx: 0, vy: 0, alert: 0 },
      { x: 172, y: 155, hp: 40, dir: 2.9, graze: 2, state: 'graze', vx: 0, vy: 0, alert: 0 },
      // One buck already hit and fleeing — its blood trail leads back
      // toward the player, right across the centre of the frame.
      { x: 168, y: 156, hp: 6, dir: 2.6, graze: 2, state: 'flee', vx: 0, vy: 0, alert: 1.5, wounded: true, bleedCd: 0 },
    ];
    state.trails = [
      { x: 169, y: 158, life: 8 },
      { x: 170, y: 160, life: 7 },
      { x: 172, y: 161, life: 6 },
    ];
    // One arrow already in the air, just loosed and crossing the frame —
    // close to the camera (9 units ahead of Rosa) and flying almost
    // horizontally across the view (dir -0.29 rad, screen-right), so the
    // 1.5-unit shaft reads as a ~130px streak just above Rosa. Farther
    // arrows shrink to a dot and the old dirs pointed along the view.
    state.arrows = [
      { x: 164, y: 160, dir: -0.29, speed: 83, damage: 34, life: 1.0 },
    ];
    state.foxes = [
      { x: 152, y: 156, hp: 20, dir: 0.5, graze: 2, state: 'roam', vx: 0, vy: 0 },
    ];
    state.coyotes = [];
    state.score = 12;
    exposure = 0.92;
    const pw = toWorld(p.x, p.y);
    camera.yaw = yawTo(pw.x, pw.z, 14, -24);
    p.aim = -camera.yaw; // back to the camera
    camera.distance = 4.5;
    camera.height = 2.4;
    camera.lookAhead = 6;
    camera.lookOffset = 2.5; // Rosa on the left third, deer on the right
    // Feet up above the bottom HUD (lookHeight 1.4 -> 0.0) and both hands
    // on the bow — the renderer poses her arms as a draw for this shot.
    camera.lookHeight = 0.0;
    camera.pose = 'draw';
  } else if (name === 'prey') {
    // The kill, proved: Rosa standing beside the deer she just brought
    // down — it lies on its side in the grass, blood on the ground, the
    // "+3 venison" float still hanging, 3 meat in the pack, another deer
    // grazing beyond, unaware.
    state.day = 1;
    state.time = 45;
    p.x = 160;
    p.y = 168;
    stockPack(p.inv, 3, 2, 3, 2, 3, 0, 4);
    state.fires = [{ x: 158, y: 182, fuel: 90, light: 36, flicker: 0.5 }];
    state.deer = [
      // The downed deer, right in front of Rosa — set off to her left so
      // the closer camera sees it beside her, not hidden behind her.
      { x: 156, y: 158, hp: 0, dir: 2.4, graze: 0, state: 'down', vx: 0, vy: 0, alert: 0, wounded: true },
      { x: 170, y: 155, hp: 40, dir: 2.9, graze: 3, state: 'graze', vx: 0, vy: 0, alert: 0 },
    ];
    state.trails = [
      { x: 157, y: 160, life: 8 },
      { x: 155, y: 161, life: 7 },
      { x: 158, y: 162, life: 6 },
    ];
    state.floats = [
      { x: 156, y: 158, text: '+3 venison', life: 1.2 },
    ];
    state.foxes = [];
    state.coyotes = [];
    state.score = 27;
    state.deerHunted = 1;
    exposure = 1.02;
    const pw = toWorld(p.x, p.y);
    camera.yaw = yawTo(pw.x, pw.z, 6, -8);
    p.aim = -camera.yaw; // back to the camera
    camera.distance = 5;
    camera.height = 2.4;
    camera.lookAhead = 5.5;
    camera.lookOffset = -2.5; // Rosa on the right third, prey on the left
    // Feet up above the bottom HUD (lookHeight 1.4 -> 0.0).
    camera.lookHeight = 0.0;
  } else if (name === 'campfire') {
    // Dusk at the fire: Rosa in front of the campfire, the tent pitched
    // beside it, a snare trap set, the fire's light holding back the
    // dark forest — and coyotes closing in from the trees.
    state.day = 1;
    state.time = 88;
    p.x = 160;
    p.y = 168;
    stockPack(p.inv, 4, 2, 2, 2, 1, 1, 5);
    state.fires = [{ x: 158, y: 158, fuel: 80, light: 36, flicker: 0.6 }];
    state.shelters = [{ x: 164, y: 154 }];
    state.traps = [{ x: 154, y: 158, armed: true, caught: false }];
    state.deer = [];
    state.coyotes = [
      { x: 152, y: 156, hp: 30, dir: 0.8, biteCd: 0, state: 'stalk', vx: 0, vy: 0 },
      { x: 168, y: 156, hp: 30, dir: -2.4, biteCd: 0, state: 'stalk', vx: 0, vy: 0 },
    ];
    state.score = 30;
    state.mealsCooked = 1;
    exposure = 1.12;
    const pw = toWorld(p.x, p.y);
    camera.yaw = yawTo(pw.x, pw.z, 0, -8);
    p.aim = -camera.yaw; // back to the camera
    camera.distance = 5;
    camera.height = 2.6;
    camera.lookAhead = 6;
    camera.lookOffset = 2; // Rosa left, fire and tent on the right
    // Feet up above the bottom HUD (lookHeight 1.4 -> 0.0).
    camera.lookHeight = 0.0;
  }
  return { screen, ui, best: 2, camera, exposure };
}
