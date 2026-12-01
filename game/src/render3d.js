// Ember Range (3D) — the three.js renderer: terrain, sky, light, fog and the
// high-poly PBR world, painted from the simulation's state. The camera rides
// behind Rosa in third person. Nothing here touches the simulation: it only
// reads world.state, and every staged screenshot is a render of this code.

import { CAMERA, TERRAIN, THEME, WORLD } from './config.js';
import {
  flowerGeometry, grassTuftGeometry, logGeometry, makeArrow, makeBush,
  makeCloud, makeCoyote, makeDeer, makeFire, makeFlax, makeFox, makeGrove,
  makePlayer, makeRock, makeTent, makeTorch, makeTrap, makeTree,
  mushroomCapGeometry, mushroomStemGeometry, mat,
} from './models.js';
import { getTextures, pbr } from './textures.js';

const T = window.THREE;
const TEX = getTextures();

export const SCREEN_TITLE = 0;
export const SCREEN_PLAY = 1;
export const SCREEN_PAUSED = 2;
export const SCREEN_OVER = 3;

const VIEW = { width: 1280, height: 720 };

/** Sim plan (x, y) to 3D world (x, z): the camp centre is the origin. */
export function simToWorld(x, y) {
  return { x: x - WORLD.width / 2, z: y - WORLD.height / 2 };
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smooth(t) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function hash2(ix, iz) {
  let n = (ix * 374761393 + iz * 668265263) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}

function vnoise(x, z) {
  const ix = Math.floor(x);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fz = z - iz;
  const a = hash2(ix, iz);
  const b = hash2(ix + 1, iz);
  const c = hash2(ix, iz + 1);
  const d = hash2(ix + 1, iz + 1);
  const u = smooth(fx);
  const v = smooth(fz);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/** The ground's height at a world point: rolling hills, a creek channel
 *  ahead-left of camp, flattened around the camp clearing. Deterministic —
 *  the same point always has the same height, in every run. */
export function terrainHeight(wx, wz) {
  let h = (vnoise(wx * TERRAIN.hillCell + 13.7, wz * TERRAIN.hillCell + 7.3) - 0.5) * TERRAIN.hillAmp
    + (vnoise(wx * TERRAIN.detailCell + 3.1, wz * TERRAIN.detailCell + 9.2) - 0.5) * TERRAIN.detailAmp;
  // Creek channel (sim 70,60 -> world -90,-100): a dip along its ellipse.
  const dx = (wx + 90) / 45;
  const dz = (wz + 100) / 14;
  const dc = dx * dx + dz * dz;
  if (dc < 1.6) h -= TERRAIN.creekDip * Math.max(0, 1 - dc / 1.6);
  // Flatten the camp clearing at the centre.
  const dC = Math.hypot(wx, wz);
  const flat = smooth((dC - TERRAIN.campRadius * 0.5) / (TERRAIN.campRadius * 0.5));
  h *= 0.25 + 0.75 * flat;
  return h;
}

function hexRgb(hex) {
  return [parseInt(hex.slice(1, 3), 16) / 255, parseInt(hex.slice(3, 5), 16) / 255, parseInt(hex.slice(5, 7), 16) / 255];
}

function mix3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function createRenderer3D(canvas, world, random) {
  const renderer = new T.WebGLRenderer({ canvas, antialias: true });
  renderer.setSize(VIEW.width, VIEW.height, false);
  renderer.shadowMap.enabled = true;
  // PCFSoftShadowMap was removed in this three.js build; PCFShadowMap is the
  // softest available type here (the renderer falls back to it anyway).
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.outputColorSpace = T.SRGBColorSpace;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(CAMERA.fov, VIEW.width / VIEW.height, 0.1, 900);
  let frame = 0;

  // ---- Sky dome: a gradient shell with the sun painted in, by phase. ----
  const skyUniforms = {
    topColor: { value: new T.Color(0x87a8d0) },
    horizonColor: { value: new T.Color(0xe8c090) },
    sunDir: { value: new T.Vector3(0.5, 0.3, 0) },
    sunColor: { value: new T.Color(0xffd9a0) },
  };
  const sky = new T.Mesh(
    new T.SphereGeometry(420, 24, 12),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      uniforms: skyUniforms,
      vertexShader: `varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
      fragmentShader: `
        uniform vec3 topColor; uniform vec3 horizonColor; uniform vec3 sunDir; uniform vec3 sunColor;
        varying vec3 vDir;
        void main(){
          float h = clamp(vDir.y, 0.0, 1.0);
          // The camera looks slightly down, so the gradient must complete
          // low in the sky: horizon band below ~2 deg, full top colour by
          // ~16 deg, otherwise the whole frame stays horizon-red.
          vec3 col = mix(horizonColor, topColor, smoothstep(0.02, 0.28, h));
          float s = max(dot(normalize(vDir), normalize(sunDir)), 0.0);
          col += sunColor * (pow(s, 600.0) * 4.0 + pow(s, 24.0) * 0.3);
          gl_FragColor = vec4(col, 1.0);
        }`,
    }),
  );
  scene.add(sky);

  // ---- Stars: a fixed shell of points, visible only at night. ----
  const starGeo = new T.BufferGeometry();
  const starPos = new Float32Array(420 * 3);
  for (let i = 0; i < 420; i += 1) {
    const a = hash2(i, 7) * Math.PI * 2;
    const e = 0.12 + hash2(i, 13) * 0.85;
    const r = 400;
    starPos[i * 3] = Math.cos(a) * Math.cos(e) * r;
    starPos[i * 3 + 1] = Math.sin(e) * r;
    starPos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * r;
  }
  starGeo.setAttribute('position', new T.BufferAttribute(starPos, 3));
  const starMat = new T.PointsMaterial({ color: 0xe8ecf4, size: 1.6, sizeAttenuation: false, transparent: true, opacity: 0, map: TEX.mist, depthWrite: false });
  const stars = new T.Points(starGeo, starMat);
  scene.add(stars);

  // ---- Lights: one sun (or moon), one sky bounce. PBR wants a stronger
  // sun than Lambert did, and a 2048 shadow map with a normal bias so the
  // high-poly curves shade without acne. ----
  const sun = new T.DirectionalLight(0xffd9a0, 3.0);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.camera.left = -70;
  sun.shadow.camera.right = 70;
  sun.shadow.camera.top = 70;
  sun.shadow.camera.bottom = -70;
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 320;
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.02;
  scene.add(sun);
  scene.add(sun.target);
  const hemi = new T.HemisphereLight(0x87a8d0, 0x3e5c28, 0.8);
  scene.add(hemi);
  // A soft warm bounce from behind the camera, so Rosa and the animals are
  // never a black silhouette against the sunset.
  const bounce = new T.DirectionalLight(0xffe0b0, 1.0);
  scene.add(bounce);
  scene.add(bounce.target);
  scene.fog = new T.Fog(0xe8c090, 60, 220);

  // ---- Environment map: a PMREM pass over a tiny procedural sky scene
  // (gradient sky + sun disc + green ground), rebuilt when the phase
  // changes, so PBR materials have something to reflect. Without it PBR
  // looks flat. The env scene is fixed geometry and colours — deterministic.
  const pmrem = new T.PMREMGenerator(renderer);
  let envPhase = '';
  let envRT = null;
  function ensureEnv(phase, topHex, horizonHex, sunHex) {
    const key = `${phase}|${topHex}|${horizonHex}|${sunHex}`;
    if (key === envPhase) return;
    envPhase = key;
    const envScene = new T.Scene();
    const grad = new T.Mesh(
      new T.SphereGeometry(50, 16, 12),
      new T.MeshBasicMaterial({ side: T.BackSide, vertexColors: true }),
    );
    const posA = grad.geometry.attributes.position;
    const colA = new Float32Array(posA.count * 3);
    const topC = new T.Color(topHex);
    const horC = new T.Color(horizonHex);
    for (let i = 0; i < posA.count; i += 1) {
      const t = clamp(posA.getY(i) / 50 * 1.6 + 0.15, 0, 1);
      const c = horC.clone().lerp(topC, t);
      colA[i * 3] = c.r;
      colA[i * 3 + 1] = c.g;
      colA[i * 3 + 2] = c.b;
    }
    grad.geometry.setAttribute('color', new T.BufferAttribute(colA, 3));
    envScene.add(grad);
    const sunDisc = new T.Mesh(
      new T.SphereGeometry(6, 12, 8),
      new T.MeshBasicMaterial({ color: sunHex }),
    );
    sunDisc.position.set(20, 18, -30);
    envScene.add(sunDisc);
    const groundDisc = new T.Mesh(
      new T.CircleGeometry(48, 24),
      new T.MeshBasicMaterial({ color: 0x3e5c28 }),
    );
    groundDisc.rotation.x = -Math.PI / 2;
    groundDisc.position.y = -8;
    envScene.add(groundDisc);
    if (envRT) envRT.dispose();
    envRT = pmrem.fromScene(envScene, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.55;
  }

  // ---- Terrain: a heightfield with a painted ground — mossy green grass,
  // dirt patches, sunlit dapples where the light breaks through the canopy,
  // lush near the creek, rock on the steep slopes. ----
  function buildTerrain() {
    const geo = new T.PlaneGeometry(TERRAIN.size, TERRAIN.size, TERRAIN.segments, TERRAIN.segments);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const ground = hexRgb(THEME.palette.ground);
    const groundAlt = hexRgb(THEME.palette.groundAlt);
    const dirt = hexRgb(THEME.palette.dirt);
    const green = hexRgb(THEME.palette.tree);
    const rock = hexRgb(THEME.palette.rock);
    for (let i = 0; i < pos.count; i += 1) {
      const wx = pos.getX(i);
      const wz = pos.getZ(i);
      const h = terrainHeight(wx, wz);
      pos.setY(i, h);
      // Slope: compare with a neighbour point.
      const slope = Math.abs(terrainHeight(wx + 2, wz) - h) + Math.abs(terrainHeight(wx, wz + 2) - h);
      const n = vnoise(wx * 0.11 + 5, wz * 0.11 + 2);
      const n2 = vnoise(wx * 0.31 + 9, wz * 0.31 + 4);
      let c = mix3(ground, groundAlt, clamp(n * 1.5 - 0.25, 0, 1));
      if (n < 0.35) c = mix3(c, dirt, (0.35 - n) * 2.4);
      if (n2 > 0.62) c = mix3(c, green, (n2 - 0.62) * 1.1);
      // Dappled light: broad sunlit patches where the sun breaks through.
      const dl = vnoise(wx * 0.08 + 21, wz * 0.08 + 11);
      if (dl > 0.62) c = mix3(c, [0.58, 0.7, 0.3], (dl - 0.62) * 0.9);
      const dcx = (wx + 90) / 45;
      const dcz = (wz + 100) / 14;
      const nearCreek = clamp(1.6 - (dcx * dcx + dcz * dcz), 0, 1);
      c = mix3(c, green, nearCreek * 0.55);
      if (slope > 0.55) c = mix3(c, rock, clamp((slope - 0.55) * 1.6, 0, 0.85));
      colors[i * 3] = c[0];
      colors[i * 3 + 1] = c[1];
      colors[i * 3 + 2] = c[2];
    }
    geo.setAttribute('color', new T.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    // PBR ground: the painted vertex colours carry the large shapes
    // (grass, dirt, dapple, creek lushness) and the procedural ground
    // texture carries the grain — map × vertex colour × normal map.
    const mesh = new T.Mesh(geo, pbr('#ffffff', {
      vertexColors: true,
      map: TEX.ground.map, bumpMap: TEX.ground.bump, bumpScale: 0.8,
      roughness: 0.95, metalness: 0, envMapIntensity: 0.25,
    }));
    mesh.receiveShadow = true;
    return mesh;
  }
  scene.add(buildTerrain());

  // ---- The creek: a sheet of water lying in its channel — low roughness
  // and a strong env reflection, so the sky and trees read in it. ----
  const creekWater = new T.Mesh(
    new T.CircleGeometry(1, 48),
    pbr(THEME.palette.water, {
      roughness: 0.08, metalness: 0, transparent: true, opacity: 0.88,
      envMapIntensity: 1.5,
    }),
  );
  creekWater.rotation.x = -Math.PI / 2;
  creekWater.rotation.z = -0.15;
  creekWater.scale.set(45, 14, 1);
  creekWater.position.set(-90, terrainHeight(-90, -100) + 1.0, -100);
  creekWater.receiveShadow = true;
  scene.add(creekWater);

  // ---- Groves: dense stands of tall oak hemming the clearing in — the
  // forest edge, on the horizon in every direction. ----
  for (const gr of world.state.groves) {
    const w = simToWorld(gr.x, gr.y);
    const grove = makeGrove(gr.w, gr.h, THEME.palette, random);
    grove.position.set(w.x, terrainHeight(w.x, w.z) - 1, w.z);
    scene.add(grove);
  }

  // ---- Ground cover: instanced grass tufts and wildflowers, scattered by
  // the seeded RNG so the same seed always grows the same forest floor, plus
  // ferns, mushrooms and fallen logs, and a ring of tall oaks closing the
  // clearing in — the forest, not an open field. Pebbles near the camp keep
  // the foreground from reading as bare dirt. ----
  function scatterGroundCover() {
    const tuftGeo = grassTuftGeometry();
    // PBR grass: the painted blade texture, alpha-tested, tinted per
    // instance by the four greens — seven blades per quad, not one flat
    // triangle. Instance greens are DARK on purpose: a vertical quad
    // facing the low dusk sun catches ~3x the direct light of the flat
    // ground, so pale tints glow as a solid rectangle at distance.
    const tuftMat = pbr('#ffffff', {
      map: TEX.grassBlade.map, alphaTest: 0.45, side: T.DoubleSide,
      roughness: 0.9, envMapIntensity: 0.1,
    });
    const tufts = new T.InstancedMesh(tuftGeo, tuftMat, 1800);
    const tuftColors = [new T.Color('#3a6a24'), new T.Color('#4a7a2c'), new T.Color('#557a34'), new T.Color('#2e5c1e')];
    const dummy = new T.Object3D();
    const flowerGeo = flowerGeometry();
    const flowerMat = pbr('#ffffff', { roughness: 0.7, envMapIntensity: 0.4 });
    const flowers = new T.InstancedMesh(flowerGeo, flowerMat, 160);
    const flowerColors = [new T.Color('#e8e0b0'), new T.Color('#d9a0b0'), new T.Color('#f4f0e8'), new T.Color('#a0b0e8'), new T.Color('#c0a0e0')];
    let ti = 0;
    let fi = 0;
    for (let i = 0; i < 3000 && ti < 1800; i += 1) {
      const sx = random.range(12, WORLD.width - 12);
      const sy = random.range(12, WORLD.height - 12);
      const w = simToWorld(sx, sy);
      if (Math.hypot(w.x, w.z) < 6) continue; // keep the campfire ring clear
      dummy.position.set(w.x, terrainHeight(w.x, w.z), w.z);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.setScalar(random.range(1.1, 2.1));
      dummy.updateMatrix();
      tufts.setMatrixAt(ti, dummy.matrix);
      tufts.setColorAt(ti, tuftColors[i % tuftColors.length]);
      ti += 1;
      if (fi < 160 && random.next() < 0.09) {
        dummy.position.set(w.x, terrainHeight(w.x, w.z), w.z);
        dummy.rotation.y = random.range(0, 6.28);
        dummy.scale.setScalar(random.range(0.8, 1.4));
        dummy.updateMatrix();
        flowers.setMatrixAt(fi, dummy.matrix);
        flowers.setColorAt(fi, flowerColors[i % flowerColors.length]);
        fi += 1;
      }
    }
    // A second, denser pass near the camp, so the foreground of every shot
    // reads as forest floor rather than bare dirt.
    for (let i = 0; i < 900 && ti < 1800; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(7, 26);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      dummy.position.set(wx, terrainHeight(wx, wz), wz);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.setScalar(random.range(1.2, 2.2));
      dummy.updateMatrix();
      tufts.setMatrixAt(ti, dummy.matrix);
      tufts.setColorAt(ti, tuftColors[i % tuftColors.length]);
      ti += 1;
    }
    tufts.count = ti;
    flowers.count = fi;
    tufts.instanceMatrix.needsUpdate = true;
    flowers.instanceMatrix.needsUpdate = true;
    if (tufts.instanceColor) tufts.instanceColor.needsUpdate = true;
    if (flowers.instanceColor) flowers.instanceColor.needsUpdate = true;
    scene.add(tufts);
    scene.add(flowers);
    // The forest ring: tall oaks closing the clearing in at 30–65 units,
    // so the trees hem every frame and no horizon is ever empty.
    for (let i = 0; i < 90; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(30, 65);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      const t = makeTree(THEME.palette, random);
      t.position.set(wx, terrainHeight(wx, wz), wz);
      t.scale.setScalar(random.range(1.4, 2.2));
      t.rotation.y = random.range(0, 6.28);
      scene.add(t);
    }
    // Ferns: big dark fronds under the trees, painted texture, alpha-tested.
    const fernMat = pbr('#3a6a28', {
      map: TEX.fern.map, alphaTest: 0.4, side: T.DoubleSide,
      roughness: 0.9, envMapIntensity: 0.1,
    });
    const ferns = new T.InstancedMesh(tuftGeo, fernMat, 90);
    for (let i = 0; i < 90; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(8, 70);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      dummy.position.set(wx, terrainHeight(wx, wz), wz);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.setScalar(random.range(1.6, 2.8));
      dummy.updateMatrix();
      ferns.setMatrixAt(i, dummy.matrix);
    }
    ferns.instanceMatrix.needsUpdate = true;
    scene.add(ferns);
    // Mushrooms: cream stems, rust-red caps with white dots, on the shady floor.
    const mushStemMat = pbr('#e8dcc0', { roughness: 0.8 });
    const mushCapMat = pbr('#ffffff', {
      map: TEX.mushroomCap.map, bumpMap: TEX.mushroomCap.bump,
      roughness: 0.55, envMapIntensity: 0.5,
    });
    const mushStems = new T.InstancedMesh(mushroomStemGeometry(), mushStemMat, 40);
    const mushCaps = new T.InstancedMesh(mushroomCapGeometry(), mushCapMat, 40);
    for (let i = 0; i < 40; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(8, 60);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      dummy.position.set(wx, terrainHeight(wx, wz), wz);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.setScalar(random.range(0.8, 1.6));
      dummy.updateMatrix();
      mushStems.setMatrixAt(i, dummy.matrix);
      mushCaps.setMatrixAt(i, dummy.matrix);
    }
    mushStems.instanceMatrix.needsUpdate = true;
    mushCaps.instanceMatrix.needsUpdate = true;
    scene.add(mushStems);
    scene.add(mushCaps);
    // Fallen logs: mossy trunks lying across the floor.
    // Fallen logs: white tint, the bark texture carries the brown (a dark
    // tint multiplied over the bark map turns them near-black).
    const logMat = pbr('#ffffff', {
      map: TEX.bark.map, bumpMap: TEX.bark.bump, bumpScale: 0.6, roughness: 0.95,
    });
    const logs = new T.InstancedMesh(logGeometry(), logMat, 12);
    for (let i = 0; i < 12; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(10, 70);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      dummy.position.set(wx, terrainHeight(wx, wz) + 0.3, wz);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.setScalar(random.range(0.8, 1.4));
      dummy.updateMatrix();
      logs.setMatrixAt(i, dummy.matrix);
    }
    logs.instanceMatrix.needsUpdate = true;
    scene.add(logs);
    // Pebbles near the camp: small stones so the foreground reads. Dark
    // grey on purpose: a pale pebble catching the low dusk sun glows as a
    // bright square against the dark ground.
    const pebbleGeo = new T.IcosahedronGeometry(0.16, 1);
    const pebbleMat = pbr('#6a6a62', {
      map: TEX.rock.map, bumpMap: TEX.rock.bump, roughness: 0.9,
      flatShading: true, envMapIntensity: 0.15,
    });
    const pebbles = new T.InstancedMesh(pebbleGeo, pebbleMat, 130);
    for (let i = 0; i < 130; i += 1) {
      const ang = random.range(0, 6.28);
      const rad = random.range(7, 42);
      const wx = Math.cos(ang) * rad;
      const wz = Math.sin(ang) * rad;
      dummy.position.set(wx, terrainHeight(wx, wz) + 0.03, wz);
      dummy.rotation.y = random.range(0, 6.28);
      dummy.scale.set(random.range(0.6, 1.8), random.range(0.4, 0.8), random.range(0.6, 1.8));
      dummy.updateMatrix();
      pebbles.setMatrixAt(i, dummy.matrix);
    }
    pebbles.instanceMatrix.needsUpdate = true;
    scene.add(pebbles);
  }
  scatterGroundCover();

  // ---- Clouds: five soft shapes drifting high over the forest. ----
  const clouds = [];
  for (let i = 0; i < 5; i += 1) {
    const c = makeCloud();
    c.position.set(-120 + i * 60 + random.range(-20, 20), 55 + random.range(0, 25), -140 + random.range(-30, 30));
    c.scale.setScalar(random.range(0.8, 1.6));
    clouds.push(c);
    scene.add(c);
  }

  // ---- Fireflies: a small drifting cloud of green-gold points, visible
  // at night and faintly at dusk — the forest's own lanterns. ----
  const FIREFLY_COUNT = 48;
  const fireflyGeo = new T.BufferGeometry();
  const fireflyBase = new Float32Array(FIREFLY_COUNT * 3);
  const fireflyPos = new Float32Array(FIREFLY_COUNT * 3);
  for (let i = 0; i < FIREFLY_COUNT; i += 1) {
    const ang = random.range(0, 6.28);
    const rad = random.range(6, 55);
    const fx = Math.cos(ang) * rad;
    const fz = Math.sin(ang) * rad;
    fireflyBase[i * 3] = fx;
    fireflyBase[i * 3 + 1] = terrainHeight(fx, fz) + random.range(0.8, 3.5);
    fireflyBase[i * 3 + 2] = fz;
  }
  fireflyPos.set(fireflyBase);
  fireflyGeo.setAttribute('position', new T.BufferAttribute(fireflyPos, 3));
  const fireflyMat = new T.PointsMaterial({ color: 0xd8ff9a, size: 0.14, transparent: true, opacity: 0, map: TEX.mist, depthWrite: false, blending: T.AdditiveBlending });
  const fireflies = new T.Points(fireflyGeo, fireflyMat);
  fireflies.frustumCulled = false;
  scene.add(fireflies);

  // ---- Atmosphere: layered mist, god rays, dust motes. ----
  // Mist sprites: big soft radial puffs between the trees at several
  // depths — the second fog layer, so the forest has air in it.
  const mists = [];
  for (let i = 0; i < 10; i += 1) {
    const m = new T.Sprite(new T.SpriteMaterial({
      map: TEX.mist, transparent: true, opacity: 0.1, depthWrite: false,
      color: 0xd8e0d0,
    }));
    const ang = random.range(0, 6.28);
    const rad = random.range(12, 70);
    const mx = Math.cos(ang) * rad;
    const mz = Math.sin(ang) * rad;
    m.position.set(mx, terrainHeight(mx, mz) + random.range(1.5, 4), mz);
    m.scale.set(random.range(18, 38), random.range(6, 12), 1);
    m.userData.baseOpacity = random.range(0.05, 0.12);
    scene.add(m);
    mists.push(m);
  }
  // God rays: narrow warm cones leaning down from the canopy, brighter at
  // the BOTTOM (light pooling on the ground) — faint on purpose: the old
  // wide cones at 0.06-0.12 opacity read as solid panels across the sky.
  const shafts = [];
  for (let i = 0; i < 4; i += 1) {
    const coneGeo = new T.ConeGeometry(random.range(1.2, 2.2), random.range(10, 14), 12, 1, true);
    const shaftMat = new T.MeshBasicMaterial({
      map: TEX.shaft, transparent: true, opacity: 0.03, depthWrite: false,
      blending: T.AdditiveBlending, side: T.DoubleSide, color: 0xffd9a0,
      fog: false,
    });
    const shaft = new T.Mesh(coneGeo, shaftMat);
    const ang = random.range(0, 6.28);
    const rad = random.range(6, 22);
    const sx = Math.cos(ang) * rad;
    const sz = Math.sin(ang) * rad;
    shaft.position.set(sx, terrainHeight(sx, sz) + 5, sz);
    shaft.rotation.z = random.range(-0.35, 0.35);
    shaft.rotation.x = random.range(-0.2, 0.2);
    shaft.userData.baseOpacity = random.range(0.02, 0.05);
    scene.add(shaft);
    shafts.push(shaft);
  }
  // Dust motes: tiny bright points drifting in the light near the camp.
  const DUST_COUNT = 120;
  const dustGeo = new T.BufferGeometry();
  const dustBase = new Float32Array(DUST_COUNT * 3);
  const dustPos = new Float32Array(DUST_COUNT * 3);
  for (let i = 0; i < DUST_COUNT; i += 1) {
    const ang = random.range(0, 6.28);
    const rad = random.range(2, 26);
    const dx = Math.cos(ang) * rad;
    const dz = Math.sin(ang) * rad;
    dustBase[i * 3] = dx;
    dustBase[i * 3 + 1] = terrainHeight(dx, dz) + random.range(0.3, 4);
    dustBase[i * 3 + 2] = dz;
  }
  dustPos.set(dustBase);
  dustGeo.setAttribute('position', new T.BufferAttribute(dustPos, 3));
  const dustMat = new T.PointsMaterial({ color: 0xfff2d0, size: 0.08, transparent: true, opacity: 0, map: TEX.mist, depthWrite: false });
  const dust = new T.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  scene.add(dust);

  // ---- Dynamic entities: one THREE.Group per sim object, kept in sync by
  // identity. Anything the sim removes disappears from the scene too. ----
  const dyn = new Map(); // sim object -> { group, kind }
  const nodeGroup = new T.Group();
  scene.add(nodeGroup);
  let lastNodes = null;

  const playerGroup = makePlayer(THEME.palette);
  scene.add(playerGroup);

  function place(group, sx, sy, lift = 0) {
    const w = simToWorld(sx, sy);
    group.position.set(w.x, terrainHeight(w.x, w.z) + lift, w.z);
  }

  function syncKind(list, kind, make, update) {
    const seen = new Set();
    for (const obj of list) {
      seen.add(obj);
      let rec = dyn.get(obj);
      if (!rec) {
        rec = { group: make(obj), kind };
        scene.add(rec.group);
        dyn.set(obj, rec);
      }
      update(obj, rec.group);
    }
    for (const [obj, rec] of [...dyn]) {
      if (rec.kind === kind && !seen.has(obj)) {
        scene.remove(rec.group);
        dyn.delete(obj);
      }
    }
  }

  function swingLegs(group, running) {
    const legs = group.userData.legs;
    if (!legs) return;
    for (let i = 0; i < legs.length; i += 1) {
      legs[i].rotation.x = running ? Math.sin(frame * 0.55 + (i % 2) * Math.PI) * 0.55 : 0;
    }
  }

  function syncNodes(state) {
    if (state.nodes === lastNodes) return;
    lastNodes = state.nodes;
    while (nodeGroup.children.length > 0) nodeGroup.remove(nodeGroup.children[0]);
    for (const n of state.nodes) {
      let g;
      if (n.kind === 'tree') g = makeTree(THEME.palette, random);
      else if (n.kind === 'rock') g = makeRock(THEME.palette, random);
      else if (n.kind === 'bush') g = makeBush(THEME.palette);
      else g = makeFlax(THEME.palette);
      place(g, n.x, n.y, 0);
      g.rotation.y = n.sway;
      nodeGroup.add(g);
    }
  }

  function syncAll(state, phase, cam) {
    syncNodes(state);
    // Rosa.
    const p = state.player;
    place(playerGroup, p.x, p.y, 0);
    playerGroup.rotation.y = -p.aim;
    const u = playerGroup.userData;
    if (p.moving) {
      u.legL.rotation.x = Math.sin(frame * 0.35) * 0.45;
      u.legR.rotation.x = -Math.sin(frame * 0.35) * 0.45;
    } else {
      u.legL.rotation.x = 0;
      u.legR.rotation.x = 0;
    }
    // Arms: at rest they hang at her sides, hands beside the coat hem.
    // In the hunt shot ('draw') both hands reach out to the sides at
    // shoulder height — right hand to the bow grip, left hand to the
    // string — so both hands read from directly behind instead of
    // foreshortening away down the camera axis.
    if (cam && cam.pose === 'draw') {
      u.armL.rotation.set(-0.5, 0, -0.5);
      u.armR.rotation.set(-0.6, 0, 0.5);
    } else {
      // At rest the arms hang in a slight A-pose (20 deg out, a touch
      // forward) so both hands read beside the coat instead of blending
      // into its silhouette from the rear camera.
      u.armL.rotation.set(-0.12, 0, -0.35);
      u.armR.rotation.set(-0.12, 0, 0.35);
    }
    // Deer.
    syncKind(state.deer, 'deer', () => makeDeer(THEME.palette), (d, g) => {
      // A downed deer lies on its side, wound showing — the hunt's end.
      // YXZ order: yaw first, then roll about the body's own long axis,
      // so the roll lays it flat instead of pitching it into the ground.
      // The roll drops the body centre from y 1.0 to y 0.07, so the lift
      // is +0.2 (not -0.75): the body rests on the grass, not under it.
      g.rotation.order = 'YXZ';
      place(g, d.x, d.y, d.state === 'down' ? 0.2 : 0);
      g.rotation.y = -d.dir;
      g.rotation.x = d.state === 'down' ? Math.PI / 2 * 0.95 : 0;
      g.rotation.z = 0;
      const neck = g.userData.neck;
      neck.rotation.z = d.state === 'graze' ? 0.55 : d.state === 'alert' ? -0.3 : 0.1;
      g.userData.wound.visible = !!d.wounded || d.state === 'down';
      swingLegs(g, d.state === 'flee');
    });
    // Foxes.
    syncKind(state.foxes, 'fox', () => makeFox(THEME.palette), (f, g) => {
      place(g, f.x, f.y, 0);
      g.rotation.y = -f.dir;
      swingLegs(g, f.state === 'flee');
    });
    // Coyotes (+ alpha).
    syncKind(state.coyotes, 'coyote', () => makeCoyote(THEME.palette, false), (c, g) => {
      place(g, c.x, c.y, 0);
      g.rotation.y = -c.dir;
      swingLegs(g, c.state === 'hunt');
    });
    syncKind(state.alpha ? [state.alpha] : [], 'alpha', () => makeCoyote(THEME.palette, true), (a, g) => {
      place(g, a.x, a.y, 0);
      g.rotation.y = -a.dir;
      swingLegs(g, true);
    });
    // Campfires — scaled up so the flames read at third-person distance.
    syncKind(state.fires, 'fire', () => { const g = makeFire(THEME.palette); g.scale.setScalar(1.35); return g; }, (f, g) => {
      place(g, f.x, f.y, 0);
      const fu = g.userData;
      const fl = 0.85 + f.flicker * 0.35;
      fu.flame.scale.set(fl, 0.85 + f.flicker * 0.4, fl);
      fu.core.scale.set(fl, 0.85 + f.flicker * 0.4, fl);
      fu.light.intensity = 24 + f.flicker * 14;
      for (let i = 0; i < fu.smoke.length; i += 1) {
        const s = fu.smoke[i];
        const rise = ((frame * 0.02 + i * 0.33) % 1) * 1.4;
        s.position.y = 1.6 + i * 0.5 + rise;
        s.position.x = Math.sin(frame * 0.03 + i) * 0.15;
        s.material.opacity = 0.28 * (1 - rise / 1.4);
      }
      const pos = fu.embers.geometry.attributes.position.array;
      for (let i = 0; i < 12; i += 1) {
        const rise = (frame * 0.6 + i * 17) % 46 / 46;
        pos[i * 3] = Math.sin(frame * 0.05 + i * 2) * 0.2;
        pos[i * 3 + 1] = 0.3 + rise * 1.8;
        pos[i * 3 + 2] = Math.cos(frame * 0.04 + i) * 0.2;
      }
      fu.embers.geometry.attributes.position.needsUpdate = true;
    });
    // Shelters, traps, torches.
    syncKind(state.shelters, 'shelter', () => makeTent(THEME.palette), (s, g) => place(g, s.x, s.y, 0));
    syncKind(state.traps, 'trap', () => makeTrap(), (t, g) => place(g, t.x, t.y, 0.05));
    syncKind(state.torches, 'torch', () => makeTorch(THEME.palette), (t, g) => place(g, t.x, t.y, 0));
    // Flying arrows.
    syncKind(state.arrows, 'arrow', () => makeArrow(), (a, g) => {
      place(g, a.x, a.y, 1.1);
      g.rotation.y = -a.dir;
    });
    // Blood trails and sprint puffs: small pools, reused every frame.
    syncTrails(state);
    syncPuffs(state);
  }

  // Pools for blood drops and grass puffs (the sim caps both lists).
  const trailPool = [];
  for (let i = 0; i < 60; i += 1) {
    const m = new T.Mesh(new T.SphereGeometry(0.2, 10, 8), mat('#7a2020', { roughness: 0.25, envMapIntensity: 0.6 }));
    m.scale.y = 0.4;
    m.visible = false;
    m.castShadow = false;
    scene.add(m);
    trailPool.push(m);
  }
  function syncTrails(state) {
    for (let i = 0; i < trailPool.length; i += 1) {
      const t = state.trails[i];
      const m = trailPool[i];
      if (!t) { m.visible = false; continue; }
      const w = simToWorld(t.x, t.y);
      m.visible = true;
      m.position.set(w.x, terrainHeight(w.x, w.z) + 0.05, w.z);
      const s = 0.8 + 0.7 * (t.life / 8);
      m.scale.set(s, 0.4 * s, s);
    }
  }
  const puffPool = [];
  for (let i = 0; i < 24; i += 1) {
    const m = new T.Mesh(
      new T.SphereGeometry(0.3, 10, 8),
      pbr('#b8c888', { transparent: true, opacity: 0.3, roughness: 1, envMapIntensity: 0.15 }),
    );
    m.visible = false;
    m.castShadow = false;
    scene.add(m);
    puffPool.push(m);
  }
  function syncPuffs(state) {
    for (let i = 0; i < puffPool.length; i += 1) {
      const pf = state.puffs[i];
      const m = puffPool[i];
      if (!pf) { m.visible = false; continue; }
      const w = simToWorld(pf.x, pf.y);
      m.visible = true;
      m.position.set(w.x, terrainHeight(w.x, w.z) + 0.2, w.z);
      const s = 0.6 + (0.6 - pf.life) * 1.6;
      m.scale.setScalar(Math.max(0.2, s));
      m.material.opacity = Math.max(0, pf.life * 0.45);
    }
  }

  // ---- Light, sky and fog by time of day. The sun rides a path that keeps
  // it ahead-left of a north-looking camera at dusk, so the golden hour
  // reads in frame: it rises east-northeast, crosses high and south at
  // noon, and sets west-northwest. Anchors are interpolated by time. ----
  const SUN_PATH = [
    { t: 0, dir: [0.45, 0.18, -0.85] },
    { t: 15, dir: [0.35, 0.55, -0.85] },
    { t: 45, dir: [0.15, 1.0, 0.25] },
    { t: 75, dir: [-0.35, 0.28, -0.85] },
    { t: 95, dir: [-0.45, 0.16, -0.85] },
    { t: 150, dir: [-0.35, 0.6, -0.55] },
  ];

  function sunDirection(time) {
    let a = SUN_PATH[0];
    let b = SUN_PATH[SUN_PATH.length - 1];
    for (let i = 0; i < SUN_PATH.length - 1; i += 1) {
      if (time >= SUN_PATH[i].t && time <= SUN_PATH[i + 1].t) { a = SUN_PATH[i]; b = SUN_PATH[i + 1]; break; }
    }
    const f = (time - a.t) / Math.max(1, b.t - a.t);
    const d = [
      lerp(a.dir[0], b.dir[0], f),
      lerp(a.dir[1], b.dir[1], f),
      lerp(a.dir[2], b.dir[2], f),
    ];
    const len = Math.hypot(d[0], d[1], d[2]) || 1;
    return new T.Vector3(d[0] / len, d[1] / len, d[2] / len);
  }

  function updateLight(phase, time, storm) {
    let sunColor;
    let sunI;
    let top;
    let horizon;
    let fogColor;
    let hemiI;
    let fogNear;
    let fogFar;
    let starO;
    if (phase === 'dawn') {
      sunColor = 0xffb070; sunI = 2.0;
      top = 0xa86a7a; horizon = 0xff9a5c; fogColor = 0xe8a878; hemiI = 0.6;
      fogNear = 50; fogFar = 240; starO = 0.15;
    } else if (phase === 'day') {
      sunColor = 0xfff2d0; sunI = 2.8;
      top = 0x5a9ad8; horizon = 0xd8e8f0; fogColor = 0xc8d8c8; hemiI = 0.75;
      fogNear = 50; fogFar = 240; starO = 0;
    } else if (phase === 'dusk') {
      sunColor = 0xff7a40; sunI = 2.6;
      top = 0x3a3a5e; horizon = 0xe2603c; fogColor = 0xc98a6a; hemiI = 0.8;
      fogNear = 40; fogFar = 220; starO = 0.25;
    } else {
      sunColor = 0xaab8d8; sunI = 0.4;
      top = 0x141428; horizon = 0x241a2e; fogColor = 0x1a1426; hemiI = 0.25;
      fogNear = 30; fogFar = 150; starO = 0.9;
    }
    const sunDir = phase === 'night'
      ? new T.Vector3(-0.35, 0.6, -0.55).normalize()
      : sunDirection(time);
    const p = world.state.player;
    const pw = simToWorld(p.x, p.y);
    const py = terrainHeight(pw.x, pw.z);
    sun.position.set(pw.x + sunDir.x * 130, py + sunDir.y * 130, pw.z + sunDir.z * 130);
    sun.target.position.set(pw.x, py, pw.z);
    sun.target.updateMatrixWorld();
    sun.color.setHex(sunColor);
    sun.intensity = sunI * (1 - storm * 0.35);
    hemi.intensity = hemiI;
    hemi.color.setHex(top);
    hemi.groundColor.setHex(0x3e5c28);
    skyUniforms.topColor.value.setHex(top);
    skyUniforms.horizonColor.value.setHex(horizon);
    skyUniforms.sunDir.value.copy(sunDir);
    skyUniforms.sunColor.value.setHex(sunColor);
    starMat.opacity = starO;
    fireflyMat.opacity = phase === 'night' ? 0.95 : phase === 'dusk' ? 0.4 : 0;
    scene.fog.color.setHex(fogColor);
    scene.fog.near = fogNear;
    scene.fog.far = fogFar * (1 - storm * 0.45);
    // The env map follows the phase sky, so reflections stay warm at dusk.
    ensureEnv(phase, top, horizon, sunColor);
    // Atmosphere by phase: mist thickest at dawn, shafts strongest at dusk
    // when the sun is low, dust only while the sun is up.
    const mistF = phase === 'dawn' ? 1.2 : phase === 'day' ? 1 : phase === 'dusk' ? 0.8 : 0.4;
    for (const m of mists) m.material.opacity = m.userData.baseOpacity * mistF;
    const shaftF = phase === 'dawn' ? 1.1 : phase === 'day' ? 1 : phase === 'dusk' ? 1.3 : 0;
    for (const s of shafts) {
      s.material.opacity = s.userData.baseOpacity * shaftF;
      s.material.color.setHex(sunColor);
    }
    dustMat.opacity = phase === 'dawn' ? 0.25 : phase === 'day' ? 0.3 : phase === 'dusk' ? 0.2 : 0;
    // Clouds drift with the frame — fixed in a staged shot, slow in play.
    for (const c of clouds) c.position.x = c.userData.x0 + frame * 0.02;
  }
  for (const c of clouds) c.userData.x0 = c.position.x;

  function setCamera(cam) {
    const p = world.state.player;
    const pw = simToWorld(p.x, p.y);
    const py = terrainHeight(pw.x, pw.z);
    const fx = Math.sin(cam.yaw);
    const fz = Math.cos(cam.yaw);
    // lookOffset slides the look target sideways (rule of thirds): the
    // player sits off-centre instead of dead in the middle of the frame.
    // Right vector is (-fz, fx); positive offset puts the player left.
    const off = cam.lookOffset ?? 0;
    const rx = -fz;
    const rz = fx;
    const cx = pw.x - fx * cam.distance;
    const cz = pw.z - fz * cam.distance;
    const cy = Math.max(py + cam.height, terrainHeight(cx, cz) + 0.8);
    camera.position.set(cx, cy, cz);
    camera.lookAt(pw.x + fx * cam.lookAhead + rx * off, py + cam.lookHeight, pw.z + fz * cam.lookAhead + rz * off);
    // The bounce rides with the camera, lifting whatever faces away from the sun.
    bounce.position.set(cx, cy + 4, cz + 6);
    bounce.target.position.set(pw.x, py + 1, pw.z);
    bounce.target.updateMatrixWorld();
  }

  const _v = new T.Vector3();
  function project(sx, sy, lift = 0) {
    const w = simToWorld(sx, sy);
    _v.set(w.x, terrainHeight(w.x, w.z) + lift, w.z).project(camera);
    return {
      x: (_v.x + 1) / 2 * VIEW.width,
      y: (1 - _v.y) / 2 * VIEW.height,
      visible: _v.z < 1,
    };
  }

  function draw(state, worldObj, cam) {
    frame += 1;
    const phase = worldObj.phase();
    syncAll(state, phase, cam);
    updateLight(phase, state.time, state.storm);
    setCamera(cam);
    // Fireflies drift on the frame — fixed in a staged shot, slow in play.
    const fp = fireflyGeo.attributes.position.array;
    for (let i = 0; i < FIREFLY_COUNT; i += 1) {
      fp[i * 3] = fireflyBase[i * 3] + Math.sin(frame * 0.05 + i * 1.7) * 0.7;
      fp[i * 3 + 1] = fireflyBase[i * 3 + 1] + Math.sin(frame * 0.03 + i * 2.3) * 0.4;
      fp[i * 3 + 2] = fireflyBase[i * 3 + 2] + Math.cos(frame * 0.04 + i * 1.3) * 0.7;
    }
    fireflyGeo.attributes.position.needsUpdate = true;
    // Dust motes drift on the frame — fixed in a staged shot, slow in play.
    const dp = dustGeo.attributes.position.array;
    for (let i = 0; i < DUST_COUNT; i += 1) {
      dp[i * 3] = dustBase[i * 3] + Math.sin(frame * 0.02 + i * 1.3) * 0.5;
      dp[i * 3 + 1] = dustBase[i * 3 + 1] + Math.sin(frame * 0.015 + i * 2.1) * 0.3;
      dp[i * 3 + 2] = dustBase[i * 3 + 2] + Math.cos(frame * 0.025 + i * 0.9) * 0.5;
    }
    dustGeo.attributes.position.needsUpdate = true;
    renderer.render(scene, camera);
  }

  /** Cinematic exposure per shot: ACES tone mapping, tuned by the scene
   *  (warm dusk, bright day, dark night with warm firelight). */
  function setExposure(v) {
    renderer.toneMappingExposure = v;
  }

  return { draw, project, camera, setCamera, setExposure };
}
