// Ember Range (3D) — the forest simulation: one fixed-step world that never
// touches the screen. The player, the deer, the coyotes, the nodes, the fire
// and the day itself all live here; the renderer only paints what this returns.
// The plan is 320x320 (the 2D game's 2400x1600 divided by 7.5) — every
// distance and speed below is the old value on that scale, so the tuning
// (how long a crossing takes, how far a deer flees) is unchanged.

import { ALPHA, BUILD, COYOTE, DEER, FOOD, FOX, NODE, PLAYER, THEME, WORLD } from './config.js';

export const EVENT_HIT = 1;
export const EVENT_OVER = 2;
export const EVENT_PICKUP = 4;
export const EVENT_BUILD = 8;
export const EVENT_SLEEP = 16;
export const EVENT_COOK = 32;
export const EVENT_SHOT = 64;
export const EVENT_KILL = 128;

const DAWN_END = 15;
const DAY_END = 75;
const DUSK_END = 95;

function dist(ax, ay, bx, by) {
  return Math.hypot(ax - bx, ay - by);
}

function clamp(value, min, max) {
  return value < min ? min : value > max ? max : value;
}

export function createWorld(random) {
  const state = {
    day: 1,
    time: 20, // seconds into the day: morning light, deer out grazing
    score: 0,
    kills: 0,
    mealsCooked: 0,
    deerHunted: 0,
    storm: 0, // rain strength 0..1
    stormTimer: 0,
    player: null,
    nodes: [],
    deer: [],
    foxes: [], // russet foxes: ambient wildlife, quick and shy
    coyotes: [],
    alpha: null,
    fires: [],
    traps: [],
    shelters: [],
    torches: [],
    arrows: [],
    trails: [], // blood drops a wounded animal leaves behind — the track to follow
    puffs: [], // grass seed and leaf litter kicked up by sprinting boots
    noise: null, // { x, y, r, life }: the last loud sound, and how far it carried
    floats: [], // floating pickup text
    creek: null,
    groves: [],
  };

  function spawnNodes() {
    const counts = {
      tree: Math.round(30 * THEME.nodeDensity),
      rock: Math.round(16 * THEME.nodeDensity),
      bush: Math.round(18 * THEME.nodeDensity),
      fiber: Math.round(16 * THEME.nodeDensity),
    };
    for (const [kind, count] of Object.entries(counts)) {
      for (let i = 0; i < count; i += 1) {
        const x = random.range(11, WORLD.width - 11);
        const y = random.range(11, WORLD.height - 11);
        // Keep the spawn clearing open so the first minutes are readable.
        if (dist(x, y, WORLD.width / 2, WORLD.height / 2) < 30) continue;
        state.nodes.push({ kind, x, y, hp: NODE[kind].hp, maxHp: NODE[kind].hp, sway: random.range(0, 6.28) });
      }
    }
  }

  function spawnDeer(count) {
    for (let i = 0; i < count; i += 1) {
      const x = random.range(20, WORLD.width - 20);
      const y = random.range(20, WORLD.height - 20);
      state.deer.push({
        x, y, hp: DEER.hp, dir: random.range(0, 6.28), graze: random.range(0, 4),
        state: 'graze', vx: 0, vy: 0, alert: 0,
      });
    }
  }

  function spawnFoxes(count) {
    for (let i = 0; i < count; i += 1) {
      const x = random.range(20, WORLD.width - 20);
      const y = random.range(20, WORLD.height - 20);
      state.foxes.push({
        x, y, hp: FOX.hp, dir: random.range(0, 6.28), graze: random.range(0, 4),
        state: 'roam', vx: 0, vy: 0,
      });
    }
  }

  function spawnCoyote() {
    const edge = random.int(0, 3);
    const x = edge === 0 ? 8 : edge === 1 ? WORLD.width - 8 : random.range(13, WORLD.width - 13);
    const y = edge === 2 ? 8 : edge === 3 ? WORLD.height - 8 : random.range(13, WORLD.height - 13);
    state.coyotes.push({
      x, y, hp: COYOTE.hp, dir: random.range(0, 6.28), biteCd: 0,
      state: 'stalk', vx: 0, vy: 0,
    });
  }

  function reset() {
    state.day = 1;
    state.time = 20;
    state.score = 0;
    state.kills = 0;
    state.mealsCooked = 0;
    state.deerHunted = 0;
    state.storm = 0;
    state.stormTimer = random.range(50, 110);
    state.nodes = [];
    state.deer = [];
    state.foxes = [];
    state.coyotes = [];
    state.alpha = null;
    state.fires = [];
    state.traps = [];
    state.shelters = [];
    state.torches = [];
    state.arrows = [];
    state.trails = [];
    state.puffs = [];
    state.noise = null;
    state.floats = [];
    state.player = {
      x: WORLD.width / 2, y: WORLD.height / 2, hp: PLAYER.maxHp,
      hunger: PLAYER.maxHunger, stamina: PLAYER.maxStamina,
      aim: -Math.PI / 2, attackCd: 0, bowCd: 0, hurtCd: 0,
      inv: { wood: 0, stone: 0, berry: 2, fiber: 0, fish: 0, meat: 0, cooked: 0, arrows: 6, water: 1 },
      selected: 0,
    };
    // The creek: a bend of water ahead-left of camp, where trout live.
    state.creek = { x: 70, y: 60, rx: 45, ry: 14 };
    // Groves: dense stands of oak the player walks around, never through.
    // The last one stands dead ahead on the horizon — the forest edge.
    state.groves = [
      { x: 47, y: 40, w: 35, h: 16 },
      { x: 264, y: 56, w: 29, h: 19 },
      { x: 247, y: 167, w: 37, h: 15 },
      { x: 160, y: 12, w: 64, h: 22 },
    ];
    spawnNodes();
    spawnDeer(Math.round(7 * THEME.deerDensity));
    spawnFoxes(3);
  }

  reset();

  function phase() {
    if (state.time < DAWN_END) return 'dawn';
    if (state.time < DAY_END) return 'day';
    if (state.time < DUSK_END) return 'dusk';
    return 'night';
  }

  function nearFire(x, y, radius) {
    for (const f of state.fires) {
      if (dist(x, y, f.x, f.y) < radius + f.light) return f;
    }
    for (const t of state.torches) {
      if (dist(x, y, t.x, t.y) < radius + 23) return t;
    }
    return null;
  }

  function inShade(x, y) {
    for (const m of state.groves) {
      if (x > m.x - m.w / 2 && x < m.x + m.w / 2 && y > m.y - m.h / 2 - 5 && y < m.y + m.h / 2) return true;
    }
    return false;
  }

  function addFloat(x, y, text) {
    state.floats.push({ x, y, text, life: 1.2 });
    if (state.floats.length > 12) state.floats.shift();
  }

  function stepPlayer(dt, input) {
    const p = state.player;
    p.attackCd = Math.max(0, p.attackCd - dt);
    p.bowCd = Math.max(0, p.bowCd - dt);
    p.hurtCd = Math.max(0, p.hurtCd - dt);
    const len = Math.hypot(input.mx, input.my);
    const sprinting = input.sprint && len > 0.1 && p.stamina > 1;
    p.moving = len > 0.1;
    p.sprinting = sprinting;
    const speed = sprinting ? PLAYER.sprintSpeed : PLAYER.speed;
    if (len > 0.1) {
      const nx = p.x + (input.mx / len) * speed * dt;
      const ny = p.y + (input.my / len) * speed * dt;
      p.x = clamp(nx, 4, WORLD.width - 4);
      p.y = clamp(ny, 4, WORLD.height - 4);
      // Sprinting boots kick up grass seed and leaf litter behind the player.
      p.puffCd = (p.puffCd ?? 0) - dt;
      if (sprinting && p.puffCd <= 0) {
        p.puffCd = 0.12;
        state.puffs.push({ x: p.x - (input.mx / len) * 2, y: p.y - (input.my / len) * 2 + 1.5, life: 0.6 });
        if (state.puffs.length > 24) state.puffs.shift();
      }
      // Groves block: slide along their edge instead of passing through.
      for (const m of state.groves) {
        if (p.x > m.x - m.w / 2 - 2 && p.x < m.x + m.w / 2 + 2 && p.y > m.y - m.h / 2 - 2 && p.y < m.y + m.h / 2 + 2) {
          p.x = clamp(nx, 4, WORLD.width - 4);
          p.y = clamp(p.y, 4, WORLD.height - 4);
          if (p.y > m.y - m.h / 2 - 2 && p.y < m.y + m.h / 2 + 2) p.x = p.x < m.x ? m.x - m.w / 2 - 2 : m.x + m.w / 2 + 2;
        }
      }
      p.stamina = clamp(p.stamina - (sprinting ? PLAYER.staminaDrain : -PLAYER.staminaRegen) * dt, 0, PLAYER.maxStamina);
    } else {
      p.stamina = clamp(p.stamina + PLAYER.staminaRegen * dt, 0, PLAYER.maxStamina);
    }
    p.aim = Math.atan2(input.ty - p.y, input.tx - p.x);
    // Hunger always ticks; sprinting burns faster.
    p.hunger = clamp(p.hunger - (PLAYER.hungerPerSecond + (sprinting ? PLAYER.sprintHungerPerSecond : 0)) * dt, 0, PLAYER.maxHunger);
    if (p.hunger <= 0) p.hp -= PLAYER.starvePerSecond * dt;
    // Night chill away from fire; noon heat away from shade or water.
    const ph = phase();
    if (ph === 'night' && !nearFire(p.x, p.y, 0)) p.hp -= THEME.coldRate * dt;
    if (ph === 'day' && state.time > 40 && state.time < 65 && !inShade(p.x, p.y)) p.hp -= THEME.heatRate * dt;
    // A drink at the creek restores a little health and the canteen.
    if (state.creek && dist(p.x, p.y, state.creek.x, state.creek.y) < 16 && p.inv.water < 3) {
      p.inv.water = 3;
      p.hp = clamp(p.hp + 4 * dt, 0, PLAYER.maxHp);
    }
  }

  function stepDeer(dt) {
    const p = state.player;
    for (const d of state.deer) {
      const dp = dist(d.x, d.y, p.x, p.y);
      const arrowNear = state.arrows.some((a) => dist(d.x, d.y, a.x, a.y) < 12);
      const heard = state.noise && dist(d.x, d.y, state.noise.x, state.noise.y) < state.noise.r;
      // A deer that hears a bowstring or a sprinting hunter, or sees one too
      // close, runs. One further off lifts its head first — the alert pose —
      // and only runs if the hunter keeps coming.
      if (dp < DEER.fleeRadius || arrowNear || heard || (p.sprinting && dp < 45)) {
        d.state = 'flee';
        d.alert = 1.5;
      } else if (d.state === 'alert') {
        d.alert -= dt;
        if (d.alert <= 0) d.state = p.moving && dp < 48 ? 'flee' : 'graze';
      } else if (d.alert > 0) {
        d.alert -= dt;
        if (d.alert <= 0) d.state = 'graze';
      } else if (p.moving && dp < 48) {
        d.state = 'alert';
        d.alert = 1.0;
      }
      if (d.state === 'flee') {
        const away = Math.atan2(d.y - p.y, d.x - p.x);
        d.dir = away;
        // A wounded deer runs harder — and bleeds as it goes, leaving a track.
        const speed = d.wounded ? DEER.speed * 1.25 : DEER.speed;
        d.x = clamp(d.x + Math.cos(away) * speed * dt, 5, WORLD.width - 5);
        d.y = clamp(d.y + Math.sin(away) * speed * dt, 5, WORLD.height - 5);
        if (d.wounded) {
          d.bleedCd = (d.bleedCd ?? 0) - dt;
          if (d.bleedCd <= 0) {
            d.bleedCd = 0.4;
            state.trails.push({ x: d.x, y: d.y, life: 8 });
            if (state.trails.length > 60) state.trails.shift();
          }
        }
      } else if (d.state === 'alert') {
        // Frozen, head up, watching. Nothing moves but the ears.
      } else {
        d.graze -= dt;
        if (d.graze <= 0) {
          d.dir = random.range(0, 6.28);
          d.graze = random.range(1.5, 5);
        }
        d.x = clamp(d.x + Math.cos(d.dir) * 3 * dt, 5, WORLD.width - 5);
        d.y = clamp(d.y + Math.sin(d.dir) * 3 * dt, 5, WORLD.height - 5);
      }
    }
  }

  /** Foxes: roam the forest floor in short trots with long pauses, and run from anything bigger — the player, a coyote, a bowstring. */
  function stepFoxes(dt) {
    const p = state.player;
    for (const f of state.foxes) {
      const dp = dist(f.x, f.y, p.x, p.y);
      let nearestCoyote = null;
      let nearestD = 21;
      for (const c of state.coyotes) {
        const dc = dist(f.x, f.y, c.x, c.y);
        if (dc < nearestD) { nearestD = dc; nearestCoyote = c; }
      }
      const coyoteNear = nearestCoyote !== null;
      const heard = state.noise && dist(f.x, f.y, state.noise.x, state.noise.y) < state.noise.r;
      if (dp < FOX.fleeRadius || coyoteNear || heard) {
        f.state = 'flee';
      } else if (f.state === 'flee' && dp > FOX.fleeRadius + 11 && !coyoteNear) {
        f.state = 'roam';
      }
      if (f.state === 'flee') {
        const away = coyoteNear
          ? Math.atan2(f.y - nearestCoyote.y, f.x - nearestCoyote.x)
          : Math.atan2(f.y - p.y, f.x - p.x);
        f.dir = away;
        f.x = clamp(f.x + Math.cos(away) * FOX.speed * dt, 5, WORLD.width - 5);
        f.y = clamp(f.y + Math.sin(away) * FOX.speed * dt, 5, WORLD.height - 5);
      } else {
        f.graze -= dt;
        if (f.graze <= 0) {
          f.dir = random.range(0, 6.28);
          f.graze = random.range(1.5, 5);
        }
        f.x = clamp(f.x + Math.cos(f.dir) * 7 * dt, 5, WORLD.width - 5);
        f.y = clamp(f.y + Math.sin(f.dir) * 7 * dt, 5, WORLD.height - 5);
      }
    }
  }

  function stepCoyotes(dt) {
    const p = state.player;
    const ph = phase();
    // Coyotes arrive at dusk and hunt through the night; a fire holds them off.
    if ((ph === 'dusk' || ph === 'night') && state.coyotes.length < Math.round(3 * THEME.coyoteDensity) + (state.day - 1)) {
      if (random.chance(dt * 0.25)) spawnCoyote();
    }
    for (const c of state.coyotes) {
      c.biteCd = Math.max(0, c.biteCd - dt);
      const dp = dist(c.x, c.y, p.x, p.y);
      const fire = nearFire(c.x, c.y, 0);
      if (fire && dp > COYOTE.fleeFromFire) {
        // Circle the firelight, looking for an opening.
        const ang = Math.atan2(c.y - fire.y, c.x - fire.x) + dt * 0.5;
        const r = COYOTE.fleeFromFire + 8;
        c.x = fire.x + Math.cos(ang) * r;
        c.y = fire.y + Math.sin(ang) * r;
        c.dir = Math.atan2(p.y - c.y, p.x - c.x);
      } else if (dp < 56) {
        c.state = 'hunt';
        const ang = Math.atan2(p.y - c.y, p.x - c.x);
        c.dir = ang;
        c.x += Math.cos(ang) * COYOTE.speed * dt;
        c.y += Math.sin(ang) * COYOTE.speed * dt;
        if (dp < 4.5 && c.biteCd <= 0 && p.hurtCd <= 0) {
          p.hp -= COYOTE.bite;
          p.hurtCd = 0.7;
          c.biteCd = COYOTE.biteCooldown;
          c.x -= Math.cos(ang) * 4;
          c.y -= Math.sin(ang) * 4;
          return EVENT_HIT;
        }
      } else {
        c.state = 'stalk';
        c.dir += (random.next() - 0.5) * dt * 2;
        c.x = clamp(c.x + Math.cos(c.dir) * 5 * dt, 5, WORLD.width - 5);
        c.y = clamp(c.y + Math.sin(c.dir) * 5 * dt, 5, WORLD.height - 5);
      }
    }
    // The alpha arrives from day 2: bigger, bolder, worth more meat.
    if (THEME.alpha && state.day >= 2 && !state.alpha && ph === 'dusk' && random.chance(dt * 0.2)) {
      state.alpha = { x: 11, y: 11, hp: ALPHA.hp, dir: 0, biteCd: 0 };
    }
    if (state.alpha) {
      const a = state.alpha;
      a.biteCd = Math.max(0, a.biteCd - dt);
      const dp = dist(a.x, a.y, p.x, p.y);
      const ang = Math.atan2(p.y - a.y, p.x - a.x);
      a.dir = ang;
      if (dp > 8) {
        a.x += Math.cos(ang) * ALPHA.speed * dt;
        a.y += Math.sin(ang) * ALPHA.speed * dt;
      } else if (a.biteCd <= 0 && p.hurtCd <= 0) {
        p.hp -= ALPHA.bite;
        p.hurtCd = 0.7;
        a.biteCd = ALPHA.biteCooldown;
        return EVENT_HIT;
      }
    }
    return 0;
  }

  function stepArrows(dt) {
    let events = 0;
    for (const a of state.arrows) {
      a.x += Math.cos(a.dir) * a.speed * dt;
      a.y += Math.sin(a.dir) * a.speed * dt;
      a.life -= dt;
      let hit = false;
      for (const d of state.deer) {
        if (dist(a.x, a.y, d.x, d.y) < 3.5) {
          d.hp -= a.damage;
          hit = true;
          if (d.hp <= 0) {
            state.deer = state.deer.filter((o) => o !== d);
            state.player.inv.meat += DEER.meat;
            state.deerHunted += 1;
            state.kills += 1;
            state.score += 15;
            addFloat(d.x, d.y, `+${DEER.meat} venison`);
            events |= EVENT_KILL;
          } else {
            // Wounded, not down: it runs hard and bleeds — follow the trail.
            d.wounded = true;
            d.bleedCd = 0;
            state.trails.push({ x: d.x, y: d.y, life: 8 });
            addFloat(d.x, d.y, 'wounded — track it');
          }
          break;
        }
      }
      if (!hit) {
        for (const f of state.foxes) {
          if (dist(a.x, a.y, f.x, f.y) < 2.7) {
            f.hp -= a.damage;
            hit = true;
            if (f.hp <= 0) {
              state.foxes = state.foxes.filter((o) => o !== f);
              state.player.inv.meat += FOX.meat;
              state.kills += 1;
              state.score += 5;
              addFloat(f.x, f.y, `+${FOX.meat} fox meat`);
              events |= EVENT_KILL;
            }
            break;
          }
        }
      }
      if (!hit) {
        for (const c of state.coyotes) {
          if (dist(a.x, a.y, c.x, c.y) < 3.2) {
            c.hp -= a.damage;
            hit = true;
            if (c.hp <= 0) {
              state.coyotes = state.coyotes.filter((o) => o !== c);
              state.player.inv.meat += COYOTE.meat;
              state.kills += 1;
              state.score += 10;
              addFloat(c.x, c.y, `+${COYOTE.meat} meat`);
              events |= EVENT_KILL;
            }
            break;
          }
        }
      }
      if (!hit && state.alpha && dist(a.x, a.y, state.alpha.x, state.alpha.y) < 4) {
        state.alpha.hp -= a.damage;
        hit = true;
        if (state.alpha.hp <= 0) {
          addFloat(state.alpha.x, state.alpha.y, `+${ALPHA.meat} meat — the old coyote is down`);
          state.player.inv.meat += ALPHA.meat;
          state.kills += 1;
          state.score += 40;
          state.alpha = null;
          events |= EVENT_KILL;
        }
      }
      if (hit || a.life <= 0 || a.x < 0 || a.x > WORLD.width || a.y < 0 || a.y > WORLD.height) {
        a.dead = true;
      }
    }
    state.arrows = state.arrows.filter((a) => !a.dead);
    return events;
  }

  function stepStructures(dt) {
    for (const f of state.fires) {
      f.fuel -= dt;
      f.flicker = random.next();
    }
    state.fires = state.fires.filter((f) => f.fuel > 0);
    for (const t of state.traps) {
      t.armed = t.armed && true;
      if (t.armed && random.chance(dt * 0.02)) {
        t.armed = false;
        t.caught = true;
        state.player.inv.meat += 1;
        state.score += 5;
        addFloat(t.x, t.y, '+1 rabbit meat');
      }
    }
  }

  function gatherAt(x, y) {
    const p = state.player;
    for (const n of state.nodes) {
      if (dist(x, y, n.x, n.y) < 9) {
        n.hp -= 1;
        const spec = NODE[n.kind];
        if (n.kind === 'tree') p.inv.wood += spec.yieldWood;
        else if (n.kind === 'rock') p.inv.stone += spec.yieldStone;
        else if (n.kind === 'bush') p.inv.berry += spec.yieldBerry;
        else if (n.kind === 'fiber') p.inv.fiber += spec.yieldFiber;
        addFloat(n.x, n.y - 3, n.kind === 'tree' ? '+1 oak' : n.kind === 'rock' ? '+1 granite' : n.kind === 'bush' ? '+1 blackberry' : '+2 flax');
        if (n.hp <= 0) {
          state.nodes = state.nodes.filter((o) => o !== n);
          state.score += 2;
        }
        return EVENT_PICKUP;
      }
    }
    // Fishing at the creek: a swing over water pulls a trout.
    if (state.creek && dist(x, y, state.creek.x, state.creek.y) < 17) {
      p.inv.fish += 1;
      state.score += 3;
      addFloat(x, y - 3, '+1 creek trout');
      return EVENT_PICKUP;
    }
    return 0;
  }

  function shootArrow() {
    const p = state.player;
    if (p.bowCd > 0 || p.inv.arrows <= 0) return 0;
    p.bowCd = PLAYER.bowCooldown;
    p.inv.arrows -= 1;
    state.arrows.push({
      x: p.x + Math.cos(p.aim) * 3, y: p.y + Math.sin(p.aim) * 3,
      dir: p.aim, speed: 83, damage: THEME.arrowDamage, life: 1.1,
    });
    // A bowstring cracks through the trees: everything nearby hears it.
    state.noise = { x: p.x, y: p.y, r: 45, life: 0.5 };
    return EVENT_SHOT;
  }

  function step(dt, input) {
    let events = 0;
    state.time += dt;
    if (state.time >= THEME.dayLength) {
      state.time -= THEME.dayLength;
      state.day += 1;
      state.score += 25;
      spawnDeer(Math.round(2 * THEME.deerDensity));
      // A new day brings fresh coyotes home; the old pack thins out.
      state.coyotes = state.coyotes.slice(0, 2);
    }
    // Rain showers roll in on a slow timer and dim the light.
    state.stormTimer -= dt;
    if (state.stormTimer <= 0) {
      state.storm = state.storm > 0.3 ? 0 : random.range(0.5, 0.9);
      state.stormTimer = random.range(45, 100);
    }
    state.storm = clamp(state.storm + (state.stormTimer < 20 ? -dt * 0.05 : 0), 0, 1);

    stepPlayer(dt, input);
    events |= stepCoyotes(dt);
    stepDeer(dt);
    stepFoxes(dt);
    events |= stepArrows(dt);
    stepStructures(dt);
    for (const f of state.floats) f.life -= dt;
    state.floats = state.floats.filter((f) => f.life > 0);
    for (const t of state.trails) t.life -= dt;
    state.trails = state.trails.filter((t) => t.life > 0);
    for (const pf of state.puffs) pf.life -= dt;
    state.puffs = state.puffs.filter((pf) => pf.life > 0);
    if (state.noise) {
      state.noise.life -= dt;
      if (state.noise.life <= 0) state.noise = null;
    }

    if (input.eatKind) {
      const kind = input.eatKind;
      const inv = state.player.inv;
      if (inv[kind] > 0) {
        inv[kind] -= 1;
        const [hunger, health] = FOOD[kind];
        state.player.hunger = clamp(state.player.hunger + hunger, 0, PLAYER.maxHunger);
        state.player.hp = clamp(state.player.hp + health, 0, PLAYER.maxHp);
        events |= EVENT_PICKUP;
      }
    }
    if (input.cookKind) {
      const kind = input.cookKind;
      const inv = state.player.inv;
      const fire = nearFire(state.player.x, state.player.y, 5);
      if (inv[kind] > 0 && fire) {
        inv[kind] -= 1;
        inv.cooked += 1;
        state.mealsCooked += 1;
        state.score += 8;
        addFloat(state.player.x, state.player.y - 4, 'cooked a meal');
        events |= EVENT_COOK;
      }
    }
    if (input.sleep) {
      const shelter = state.shelters.find((s) => dist(state.player.x, state.player.y, s.x, s.y) < 12);
      if (shelter && phase() === 'night') {
        state.time = 0;
        state.day += 1;
        state.player.hp = clamp(state.player.hp + 20, 0, PLAYER.maxHp);
        state.player.hunger = clamp(state.player.hunger - 15, 0, PLAYER.maxHunger);
        state.score += 25;
        events |= EVENT_SLEEP;
      }
    }
    if (input.refuel) {
      const fire = nearFire(state.player.x, state.player.y, 5);
      if (fire && state.player.inv.wood > 0) {
        state.player.inv.wood -= 1;
        fire.fuel += 60;
        events |= EVENT_BUILD;
      }
    }
    if (input.attack && state.player.attackCd <= 0) {
      state.player.attackCd = PLAYER.meleeCooldown;
      // A hatchet strike thuds through the grass: deer nearby hear it too.
      state.noise = { x: input.tx, y: input.ty, r: 21, life: 0.4 };
      events |= gatherAt(input.tx, input.ty);
    }
    if (input.shoot) events |= shootArrow();

    if (state.player.hp <= 0) {
      state.player.hp = 0;
      events |= EVENT_OVER;
    }
    return events;
  }

  function canAfford(recipe) {
    const inv = state.player.inv;
    return (recipe.wood ?? 0) <= inv.wood && (recipe.stone ?? 0) <= inv.stone && (recipe.fiber ?? 0) <= inv.fiber;
  }

  function pay(recipe) {
    const inv = state.player.inv;
    inv.wood -= recipe.wood ?? 0;
    inv.stone -= recipe.stone ?? 0;
    inv.fiber -= recipe.fiber ?? 0;
  }

  function build(kind, x, y) {
    const p = state.player;
    if (kind === 'arrows') {
      const recipe = BUILD.arrows;
      if (!canAfford(recipe)) return false;
      pay(recipe);
      p.inv.arrows += recipe.count;
      return true;
    }
    const recipe = BUILD[kind];
    if (!recipe || !canAfford(recipe)) return false;
    if (dist(x, y, p.x, p.y) > 21) return false;
    pay(recipe);
    if (kind === 'fire') state.fires.push({ x, y, fuel: recipe.fuelSeconds, light: recipe.light, flicker: 0 });
    else if (kind === 'trap') state.traps.push({ x, y, armed: true, caught: false });
    else if (kind === 'shelter') state.shelters.push({ x, y });
    else if (kind === 'torch') state.torches.push({ x, y });
    state.score += 10;
    addFloat(x, y - 3, `built ${recipe.label.toLowerCase()}`);
    return true;
  }

  return {
    state,
    reset,
    step,
    build,
    phase,
    nearFire,
  };
}
