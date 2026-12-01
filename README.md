# makefun-best-survival-game-20261130-slot2

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/adeqaila/makefun-best-survival-game-20261130-slot2/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/adeqaila/makefun-best-survival-game-20261130-slot2/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

Ember Range 3D is a third-person Western survival game that runs offline in a desktop browser. You are Rosa, a trail cook with a bow, alone in a small clearing deep in the forest: hunt deer with the bow — a deer that hears the bowstring lifts its head, and one only wounded runs hard and bleeds, leaving a trail to follow — gather oak and granite, keep the campfire lit against the coyotes circling the light, cook trail stew over the embers, and sleep in a canvas tent when the night is done. Foxes trot between the trees, rain showers roll in on the wind, and from day two Emberfang, the old coyote, hunts the dark. The sun rides low at dawn and dusk, so the forest burns gold and the shadows run long; at night the fire is the only warm light for miles, and fireflies drift between the trees. Every arrow is a choice between the hunt and the fire, and every night is longer than the last.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — WASD to move, Shift to sprint, mouse to look (click the game to lock the pointer), click to chop and gather, right-click to loose an arrow, B to build, F to eat, C to cook, E to sleep in a tent, R to feed the campfire.

## How it is made

The world is procedural: a seeded heightmap forest clearing ringed by tall oaks, with a creek, ferns, mushrooms and fallen logs, and instanced grass and wildflowers; Rosa, the deer, the foxes, and the coyotes are high-poly models built from code, with PBR materials (canvas-painted bark, fur, rock, wood and leaf textures plus procedural bump and normal maps), a procedural PMREM environment map, ACES tone mapping with per-shot exposure, soft 2048 shadows, layered mist, god rays, dust motes, and fireflies. Rendering uses three.js 0.186.1, vendored at `game/vendor/three.min.js` (MIT License, © the three.js authors). No network, no downloaded assets — everything ships inside `game/`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=n1arxkqj&utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
