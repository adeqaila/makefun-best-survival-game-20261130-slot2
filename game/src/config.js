// Ember Range (3D) — the same Western survival game, rebuilt in three.js:
// a third-person view in a small clearing deep in the forest, golden-hour
// light, a bow, deer, foxes and coyotes. The simulation still runs on a
// 2D plan (x, y) — the renderer maps it to 3D (x, height, z). Every number
// and colour the sim uses lives here; nothing below depends on the screen.
//
// Scale note: the 2D game ran on a 2400x1600 plan; this 3D clearing is
// 320x320, so every distance and speed is the old value divided by 7.5 —
// the tuning (how long a crossing takes, how far a deer flees) is unchanged.

export const THEME = {
  name: 'Ember Range',
  tagline: 'Keep the Fire Alive',
  hero: 'Rosa, a trail cook with a bow',
  // What the player gathers, builds and fears — the game's own names.
  woodName: 'Oak',
  stoneName: 'Granite',
  berryName: 'Blackberry',
  fiberName: 'Flax fiber',
  fishName: 'Creek trout',
  meatName: 'Venison',
  creatureName: 'Coyote',
  alphaName: 'Emberfang, the old coyote',
  fireName: 'Campfire',
  shelterName: 'Canvas tent',
  // Systems the theme switches on or off.
  fishing: true,
  alpha: true,
  coldRate: 2.2, // health lost per second at night, away from fire
  heatRate: 1.2, // health lost per second at noon, away from shade or water
  weatherKind: 'rain', // dust | rain | embers | spores
  dayLength: 150, // seconds per day: dawn 15, day 60, dusk 20, night 55
  deerDensity: 1.0, // multiplier on deer spawns
  coyoteDensity: 1.0, // multiplier on coyote spawns
  nodeDensity: 1.0, // multiplier on gather nodes
  arrowDamage: 34, // bow damage per hit
  fireLight: 43, // campfire light radius, sim units
  cookBonus: 0, // extra hunger from cooked meals
  palette: {
    skyDawn: '#ff9a5c', skyDay: '#7fb2e0', skyDusk: '#e2603c', skyNight: '#241a2e',
    ground: '#4a7a2e', groundAlt: '#3e6b28', dirt: '#6a5a3c', water: '#3f7fc0',
    tree: '#3e7a2c', treeDark: '#2c5c20', treeTrunk: '#5c3a24',
    rock: '#9a9a90', bush: '#356b20', berry: '#5a2a6e',
    player: '#e8b64a', playerDark: '#a87c2e', playerCloth: '#8a4a34', playerHat: '#a8824a',
    deer: '#a87c4a', deerDark: '#7a5a34',
    wolf: '#7a5c46', wolfDark: '#5c4232', alpha: '#3e2a24',
    fox: '#b06030', foxDark: '#7a4020',
    fire: '#ff8c2e', fireCore: '#ffd23c', ember: '#ff6b35',
    panel: '#2a1a10', panelEdge: '#c8a878', text: '#fff3e0', muted: '#d9b898',
    hp: '#d9483a', hunger: '#f2a93c', stamina: '#7ec850',
  },
};

/** The playfield, in sim units: one small clearing in deep forest (320 x
 *  320), dense on purpose — the camera sees the whole camp at once, and the
 *  trees close in around it so no frame is ever empty. */
export const WORLD = { width: 320, height: 320 };

/** Third-person camera: how far behind the player, how high, how far ahead
 *  it looks. The staged screenshots fix these per shot. */
export const CAMERA = {
  distance: 7.5, // units behind the player
  height: 3.4, // units above the player's feet
  lookAhead: 9, // units ahead of the player the camera aims at
  lookHeight: 1.4,
  fov: 55,
};

/** Terrain: rolling hills from seeded value noise, a creek channel and a
 *  flattened camp clearing at the centre. */
export const TERRAIN = {
  size: 440, // terrain mesh spans a little beyond the sim bounds
  segments: 160, // 160x160 grid — ~51k triangles, smooth high-poly ground
  hillAmp: 7, // broad hills
  hillCell: 0.045, // noise cells per unit
  detailAmp: 2.2,
  detailCell: 0.13,
  campRadius: 34, // flattened around the camp centre
  creekDip: 2.6, // how deep the creek channel cuts
};

export const STEP = 1 / 60;

export const PLAYER = {
  radius: 2,
  speed: 29,
  sprintSpeed: 41,
  maxHp: 100,
  maxHunger: 100,
  maxStamina: 100,
  hungerPerSecond: 0.42,
  sprintHungerPerSecond: 0.85,
  starvePerSecond: 2,
  staminaDrain: 22, // per second while sprinting
  staminaRegen: 14, // per second while walking
  bowRange: 45,
  bowCooldown: 0.55,
  bowDamage: 34,
  meleeRange: 8,
  meleeCooldown: 0.38,
  meleeDamage: 12,
};

/** Gather nodes: hit points and what one hit yields. */
export const NODE = {
  tree: { hp: 3, yieldWood: 1 },
  rock: { hp: 3, yieldStone: 1 },
  bush: { hp: 2, yieldBerry: 1 },
  fiber: { hp: 1, yieldFiber: 2 },
};

/** Build recipes: what a structure costs and what it does. */
export const BUILD = {
  fire: { wood: 5, stone: 3, light: 36, warmth: 43, fuelSeconds: 120, label: 'Campfire' },
  trap: { wood: 3, stone: 0, damage: 30, label: 'Snare trap' },
  shelter: { wood: 8, stone: 0, fiber: 4, label: 'Canvas tent' },
  torch: { wood: 1, stone: 0, fiber: 1, light: 23, label: 'Torch' },
  arrows: { wood: 2, fiber: 1, count: 5, label: 'Arrows x5' },
};

export const DEER = {
  hp: 40, speed: 25, fleeRadius: 35, meat: 3, hide: 1,
};

export const COYOTE = {
  hp: 30, speed: 21, bite: 12, biteCooldown: 0.9, fleeFromFire: 20, meat: 2,
};

/** Foxes: quick, shy, russet — ambient wildlife that flees from everything. */
export const FOX = {
  hp: 20, speed: 31, fleeRadius: 19, meat: 1,
};

export const ALPHA = {
  hp: 95, speed: 23, bite: 20, biteCooldown: 0.8, fleeFromFire: 11, meat: 4,
};

/** Food values: [hunger restored, health restored]. Raw food is weak; cooking at a fire makes a proper meal. */
export const FOOD = {
  berry: [9, 0], fish: [14, 2], meat: [6, -2],
  cooked: [26, 6],
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best run is kept between visits (this browser only). */
export const BEST_KEY = 'ember-range.best';
