// Ember Range (3D) — every visible thing, built from primitives in code:
// no downloaded art, no external files. Each builder returns a
// THREE.Group with its origin at ground level, facing +X in local space;
// the renderer turns it by rotation.y = -dir to face a sim direction.
// Materials are PBR (MeshStandardMaterial) with procedural canvas
// textures — bark, fur, rock, leaf — and smooth high-poly geometry:
// spheres and cylinders with real segment counts, merged canopy and
// foliage so the triangle count grows without the draw calls.

const T = window.THREE;

import { getTextures, pbr } from './textures.js';

const TEX = getTextures();

/** PBR material for a colour: roughness/metalness per surface via `extra`
 *  (map, bumpMap, roughness, metalness, emissive, transparent, opacity,
 *  alphaTest, envMapIntensity, flatShading). Shared and cached. */
export function mat(color, extra = {}) {
  return pbr(color, extra);
}

function mesh(geo, material, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** A leg whose geometry hangs below its origin, so rotation.x swings it
 *  from the hip. */
function legGeo(r, len) {
  const g = new T.CylinderGeometry(r, r * 0.7, len, 10);
  g.translate(0, -len / 2, 0);
  return g;
}

/** An arm whose geometry hangs below its origin, so rotation.x swings it
 *  from the shoulder (forward when negative) and rotation.z across. */
function armGeo(r, len) {
  const g = new T.CylinderGeometry(r, r * 0.85, len, 10);
  g.translate(0, -len / 2, 0);
  return g;
}

function box(w, h, d, color, x = 0, y = 0, z = 0, extra) {
  return mesh(new T.BoxGeometry(w, h, d), mat(color, extra), x, y, z);
}

function ball(r, color, x = 0, y = 0, z = 0, extra, sx = 1, sy = 1, sz = 1, wSeg = 16, hSeg = 12) {
  const m = mesh(new T.SphereGeometry(r, wSeg, hSeg), mat(color, extra), x, y, z);
  m.scale.set(sx, sy, sz);
  return m;
}

function cone(r, h, color, x = 0, y = 0, z = 0, extra, seg = 14) {
  return mesh(new T.ConeGeometry(r, h, seg), mat(color, extra), x, y, z);
}

function cyl(rt, rb, h, color, x = 0, y = 0, z = 0, extra, seg = 14) {
  return mesh(new T.CylinderGeometry(rt, rb, h, seg), mat(color, extra), x, y, z);
}

/** Apply a transform to a geometry in place (for merging parts). */
function xform(geo, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  const m = new T.Matrix4();
  const q = new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz));
  m.compose(new T.Vector3(x, y, z), q, new T.Vector3(sx, sy, sz));
  geo.applyMatrix4(m);
  return geo;
}

/** One mesh from many transformed parts sharing a material — the canopy
 *  of a tree, the leaves of a bush — so a tree costs 3 draw calls, not 9. */
function mergedMesh(geos, material) {
  const m = new T.Mesh(mergeGeometries(geos), material);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

/** Rosa, the trail cook: wide-brim hat, red bandana, brown coat, bow in
 *  hand, quiver on her back. Seen from behind by the third-person camera.
 *  High-poly: a capsule coat, rounded head and hat, boots and a belt.
 *  Arms hang at her sides at rest (sleeves + skin hands, pivoted at the
 *  shoulders so the renderer can pose them — both hands reach for the
 *  bow when she draws in the hunt shot). */
export function makePlayer(pal) {
  const g = new T.Group();
  const cloth = { map: TEX.canvas.map, bumpMap: TEX.canvas.bump, bumpScale: 0.3, roughness: 0.95 };
  const legL = mesh(legGeo(0.09, 0.75), mat('#3a2e24', { roughness: 0.95 }), -0.13, 0.75, 0);
  const legR = mesh(legGeo(0.09, 0.75), mat('#3a2e24', { roughness: 0.95 }), 0.13, 0.75, 0);
  g.add(legL, legR);
  // Arms: coat sleeves pivoted at the shoulder, skin hands at the ends.
  // The sleeve hangs 0.52 below the shoulder, the hand sits just under it,
  // so at rest the hands show beside the coat hem, clear of the body.
  function makeArm(side) {
    const arm = new T.Group();
    arm.position.set(0.32 * side, 1.48, 0);
    arm.add(mesh(armGeo(0.075, 0.52), mat(pal.playerCloth, cloth), 0, 0, 0));
    arm.add(ball(0.07, '#e8b88a', 0, -0.56, 0, { roughness: 0.6 }));
    arm.rotation.z = -0.1 * side; // slight outward tilt at rest
    return arm;
  }
  const armL = makeArm(-1);
  const armR = makeArm(1);
  g.add(armL, armR);
  // Boots: rounded toes under the coat hem.
  g.add(ball(0.11, '#2e2018', -0.13, 0.07, 0.06, { roughness: 0.7 }, 1, 0.6, 1.5, 10, 8));
  g.add(ball(0.11, '#2e2018', 0.13, 0.07, 0.06, { roughness: 0.7 }, 1, 0.6, 1.5, 10, 8));
  // Coat: a capsule, wider at the shoulders, with a belt and a bandana knot.
  const coatGeo = new T.CapsuleGeometry(0.28, 0.42, 6, 14);
  const coat = mesh(coatGeo, mat(pal.playerCloth, cloth), 0, 1.12, 0);
  coat.scale.set(1, 1, 0.62);
  g.add(coat);
  const belt = mesh(new T.TorusGeometry(0.29, 0.035, 8, 20), mat('#3a2412', { roughness: 0.8 }), 0, 0.98, 0);
  belt.rotation.x = Math.PI / 2;
  belt.scale.set(1, 0.62, 1);
  g.add(belt);
  g.add(box(0.4, 0.14, 0.06, '#c94a3a', 0.1, 1.32, 0.18, { roughness: 0.9 })); // bandana knot
  g.add(ball(0.16, '#e8b88a', 0, 1.62, 0, { roughness: 0.6 })); // head
  const brim = cyl(0.34, 0.36, 0.04, pal.playerHat, 0, 1.74, 0, { roughness: 1 }, 20);
  const dome = ball(0.17, pal.playerHat, 0, 1.76, 0, { roughness: 1 }, 0.9, 0.55, 0.9);
  g.add(brim, dome);
  // Bow, held out to the right, arc vertical, string toward the body.
  const bow = new T.Group();
  const arc = mesh(new T.TorusGeometry(0.34, 0.028, 8, 20, 2.4), mat('#6a4a2e', { map: TEX.wood.map, bumpMap: TEX.wood.bump, roughness: 0.7 }));
  arc.rotation.z = Math.PI / 2 - 1.2;
  const string = cyl(0.006, 0.006, 0.62, '#e8dcc0', 0, 0, 0, { roughness: 0.6 }, 6);
  string.rotation.z = Math.PI / 2;
  bow.add(arc, string);
  bow.position.set(0.34, 1.05, 0.2);
  bow.rotation.y = -0.5;
  g.add(bow);
  // Quiver on the back with two arrow shafts showing.
  g.add(cyl(0.07, 0.07, 0.5, '#d8c8b8', -0.05, 1.25, -0.22, { map: TEX.wood.map, bumpMap: TEX.wood.bump, roughness: 0.85 }, 12));
  g.add(cyl(0.015, 0.015, 0.4, '#e8dcc0', -0.05, 1.55, -0.22, { roughness: 0.6 }, 6));
  g.userData = { legL, legR, bow, armL, armR };
  return g;
}

/** A deer: long body, neck that lifts when alert and drops to graze, legs
 *  that run, antlers, a white tail-flag when it flees, a wound that shows
 *  when it is hit. High-poly: fur texture, a rounded muzzle, branched
 *  antlers with three tines. */
export function makeDeer(pal) {
  const g = new T.Group();
  const fur = { map: TEX.fur.map, bumpMap: TEX.fur.bump, bumpScale: 0.3, roughness: 0.85 };
  const body = ball(0.62, pal.deer, 0, 1.0, 0, fur, 1.35, 0.72, 0.62, 20, 14);
  g.add(body);
  // A pale belly, tucked under the body.
  g.add(ball(0.55, '#c8a888', 0, 0.82, 0, { roughness: 0.9 }, 1.2, 0.5, 0.55, 14, 10));
  const neck = new T.Group();
  neck.position.set(0.72, 1.15, 0);
  const neckMesh = cyl(0.11, 0.15, 0.6, pal.deer, 0, 0.28, 0, fur, 12);
  neckMesh.rotation.z = -0.5;
  const head = ball(0.17, pal.deer, 0.3, 0.55, 0, fur, 1.3, 0.85, 0.8);
  const snout = ball(0.11, pal.deerDark, 0.48, 0.5, 0, { roughness: 0.7 }, 1.4, 0.8, 0.8, 12, 10);
  const nose = ball(0.05, '#2a1a16', 0.58, 0.52, 0, { roughness: 0.4 }, 1, 0.8, 1, 8, 6);
  const earL = cone(0.05, 0.16, pal.deerDark, 0.24, 0.72, 0.1, { roughness: 0.85 }, 8);
  const earR = cone(0.05, 0.16, pal.deerDark, 0.24, 0.72, -0.1, { roughness: 0.85 }, 8);
  neck.add(neckMesh, head, snout, nose, earL, earR);
  // Antlers: a main beam with three tines each side.
  for (const s of [-1, 1]) {
    const a1 = cyl(0.02, 0.03, 0.42, '#e8dcc0', 0.34, 0.8, 0.08 * s, { roughness: 0.6 }, 8);
    a1.rotation.z = -0.35;
    const a2 = cyl(0.015, 0.02, 0.2, '#e8dcc0', 0.42, 0.92, 0.08 * s, { roughness: 0.6 }, 8);
    a2.rotation.z = -1.1;
    const a3 = cyl(0.012, 0.018, 0.16, '#e8dcc0', 0.3, 0.98, 0.08 * s, { roughness: 0.6 }, 8);
    a3.rotation.z = 0.3;
    neck.add(a1, a2, a3);
  }
  g.add(neck);
  const legs = [];
  for (const [lx, lz] of [[0.45, 0.2], [0.45, -0.2], [-0.45, 0.2], [-0.45, -0.2]]) {
    const leg = mesh(legGeo(0.055, 1.0), mat(pal.deerDark, { roughness: 0.85 }), lx, 1.0, lz);
    legs.push(leg);
    g.add(leg);
  }
  const tail = cone(0.09, 0.2, '#f4f0e8', -0.82, 1.15, 0, { roughness: 0.9 }, 8);
  tail.rotation.z = 1.2;
  g.add(tail);
  g.add(tail);
  const wound = ball(0.09, '#7a2020', -0.2, 1.05, 0.4, {}, 1, 0.5, 0.4);
  wound.visible = false;
  g.add(wound);
  g.userData = { neck, head, legs, wound };
  return g;
}

/** A fox: russet, quick, small — pointed ears, a bushy tail with a white tip. */
export function makeFox(pal) {
  const g = new T.Group();
  const fur = { map: TEX.fur.map, bumpMap: TEX.fur.bump, bumpScale: 0.3, roughness: 0.85 };
  g.add(ball(0.3, pal.fox, 0, 0.45, 0, fur, 1.5, 0.7, 0.62, 18, 12));
  const head = ball(0.16, pal.fox, 0.48, 0.55, 0, fur, 1.1, 0.9, 0.9);
  g.add(head);
  g.add(ball(0.07, pal.foxDark, 0.62, 0.5, 0, { roughness: 0.7 }, 1.3, 0.8, 0.8, 10, 8));
  g.add(cone(0.05, 0.16, pal.foxDark, 0.44, 0.68, 0.09, { roughness: 0.85 }, 8));
  g.add(cone(0.05, 0.16, pal.foxDark, 0.44, 0.68, -0.09, { roughness: 0.85 }, 8));
  // Bushy tail, sweeping back and up, white-tipped.
  const tail = cone(0.14, 0.55, pal.fox, -0.55, 0.5, 0, fur, 12);
  tail.rotation.z = 1.1;
  g.add(tail);
  g.add(ball(0.06, '#f4f0e8', -0.78, 0.68, 0, { roughness: 0.9 }));
  const legs = [];
  for (const [lx, lz] of [[0.22, 0.12], [0.22, -0.12], [-0.22, 0.12], [-0.22, -0.12]]) {
    const leg = mesh(legGeo(0.04, 0.45), mat(pal.foxDark, { roughness: 0.85 }), lx, 0.45, lz);
    legs.push(leg);
    g.add(leg);
  }
  g.userData = { legs };
  return g;
}

/** A coyote: lean, grey-brown, tail held low, eyes that catch the dark. */
export function makeCoyote(pal, isAlpha = false) {
  const g = new T.Group();
  const s = isAlpha ? 1.35 : 1;
  const coat = isAlpha ? pal.alpha : pal.wolf;
  const dark = isAlpha ? '#2a1a16' : pal.wolfDark;
  const fur = { map: TEX.fur.map, bumpMap: TEX.fur.bump, bumpScale: 0.3, roughness: 0.85 };
  g.add(ball(0.42, coat, 0, 0.75, 0, fur, 1.5, 0.68, 0.6, 18, 12));
  const head = ball(0.19, coat, 0.62, 0.85, 0, fur, 1.3, 0.9, 0.9);
  const snout = ball(0.11, dark, 0.85, 0.8, 0, { roughness: 0.7 }, 1.4, 0.8, 0.8, 12, 10);
  g.add(head, snout);
  g.add(cone(0.06, 0.2, dark, 0.58, 1.05, 0.1, { roughness: 0.85 }, 8));
  g.add(cone(0.06, 0.2, dark, 0.58, 1.05, -0.1, { roughness: 0.85 }, 8));
  // Eyes: emissive, so they glint in the night shots.
  const eyeMat = mat(isAlpha ? '#ff5a3c' : '#ffd23c', { emissive: isAlpha ? '#ff5a3c' : '#ffd23c', emissiveIntensity: 0.9, roughness: 0.3 });
  g.add(mesh(new T.SphereGeometry(0.035, 10, 8), eyeMat, 0.78, 0.9, 0.09));
  g.add(mesh(new T.SphereGeometry(0.035, 10, 8), eyeMat, 0.78, 0.9, -0.09));
  const tail = cyl(0.07, 0.1, 0.6, dark, -0.62, 0.55, 0, { roughness: 0.85 }, 12);
  tail.rotation.z = 1.9;
  g.add(tail);
  const legs = [];
  for (const [lx, lz] of [[0.3, 0.14], [0.3, -0.14], [-0.3, 0.14], [-0.3, -0.14]]) {
    const leg = mesh(legGeo(0.05, 0.75), mat(dark, { roughness: 0.85 }), lx, 0.75, lz);
    legs.push(leg);
    g.add(leg);
  }
  g.scale.setScalar(s);
  g.userData = { legs };
  return g;
}

/** Oak: a tall straight trunk and a layered leafy canopy. High-poly: bark
 *  texture, a branch, a root flare, and the canopy merged into one mesh
 *  (six blobs, two tones via vertex colours) — 3 draw calls per tree. */
export function makeTree(pal, random) {
  const g = new T.Group();
  const lean = (random.next() - 0.5) * 0.3;
  const bark = { map: TEX.bark.map, bumpMap: TEX.bark.bump, bumpScale: 0.6, roughness: 0.95 };
  // Trunk tint is a LIGHT warm grey: the bark texture carries the brown,
  // and a dark tint multiplied over it turns the trunk near-black.
  const trunkTint = '#c8b8a8';
  const trunk = cyl(0.16, 0.26, 2.4, trunkTint, 0, 1.2, 0, bark, 12);
  trunk.rotation.z = lean;
  g.add(trunk);
  const flare = cone(0.34, 0.5, trunkTint, 0, 0.2, 0, bark, 12);
  flare.rotation.z = lean;
  g.add(flare);
  const branch = cyl(0.05, 0.09, 1.1, trunkTint, 0.7, 2.3, 0.2, bark, 8);
  branch.rotation.z = -0.7;
  g.add(branch);
  const leafMat = pbr('#ffffff', {
    map: TEX.leaf.map, bumpMap: TEX.leaf.bump, bumpScale: 0.4, roughness: 0.85,
    envMapIntensity: 0.5, vertexColors: true,
  });
  const blobs = [];
  for (const [dx, dy, dz, r, tone] of [
    [-0.8, 0, 0, 1.1, pal.tree], [0.8, 0.15, 0.1, 1.2, pal.tree],
    [0, 0.6, -0.1, 1.1, pal.tree], [0.1, 0.1, 0.6, 0.9, pal.tree],
    [-0.2, -0.2, -0.5, 0.8, pal.tree], [0.3, 0.15, 0.1, 0.7, pal.treeDark],
  ]) {
    const geo = new T.IcosahedronGeometry(r, 1);
    xform(geo, dx, dy, dz, 0, 0, 0, 1, 0.85, 1);
    paintGeo(geo, tone);
    blobs.push(geo);
  }
  const canopy = mergedMesh(blobs, leafMat);
  canopy.position.set(lean * 1.6, 2.7, 0);
  g.add(canopy);
  return g;
}

/** A grove: a dense stand of tall oaks on a dark undergrowth slab, the
 *  forest edge that hems the clearing in. Trees are tall (1.7–2.5×) so the
 *  stand reads as forest even from across the map. */
export function makeGrove(w, h, pal, random) {
  const g = new T.Group();
  const slab = box(w, 2.2, h, pal.treeDark, 0, 1.1, 0);
  slab.castShadow = false;
  g.add(slab);
  const count = Math.max(6, Math.round((w * h) / 70));
  for (let i = 0; i < count; i += 1) {
    const t = makeTree(pal, random);
    t.position.set((random.next() - 0.5) * (w - 4), 1.6, (random.next() - 0.5) * (h - 4));
    t.scale.setScalar(1.7 + random.next() * 0.8);
    t.rotation.y = random.next() * 6.28;
    g.add(t);
  }
  return g;
}

/** A grey boulder: faceted, rough, with a procedural rock texture. */
export function makeRock(pal, random) {
  const g = new T.Group();
  const rock = mesh(
    new T.IcosahedronGeometry(0.7, 1),
    mat(pal.rock, { map: TEX.rock.map, bumpMap: TEX.rock.bump, bumpScale: 0.7, roughness: 0.95, flatShading: true }),
  );
  rock.scale.set(1 + random.next() * 0.5, 0.55 + random.next() * 0.3, 0.8 + random.next() * 0.4);
  rock.rotation.y = random.next() * 6.28;
  g.add(rock);
  return g;
}

/** Blackberry: round leafy balls with dark berries, merged into 2 meshes. */
export function makeBush(pal) {
  const g = new T.Group();
  const leafMat = pbr('#ffffff', {
    map: TEX.leaf.map, bumpMap: TEX.leaf.bump, bumpScale: 0.4, roughness: 0.85,
    envMapIntensity: 0.5, vertexColors: true,
  });
  const leaves = [];
  for (const [dx, dy, dz] of [[-0.4, 0.3, 0], [0, 0.4, 0.1], [0.4, 0.3, -0.05], [0.15, 0.25, 0.25], [-0.2, 0.25, -0.2], [0, 0.55, -0.1]]) {
    const geo = new T.SphereGeometry(0.32, 10, 8);
    xform(geo, dx, dy, dz, 0, 0, 0, 1, 0.9, 1);
    paintGeo(geo, pal.bush);
    leaves.push(geo);
  }
  g.add(mergedMesh(leaves, leafMat));
  const berries = [];
  for (const [dx, dy, dz] of [[-0.35, 0.6, 0.05], [0.3, 0.65, 0.1], [0.45, 0.45, 0], [-0.1, 0.7, -0.05], [0.15, 0.5, 0.3]]) {
    berries.push(xform(new T.SphereGeometry(0.08, 8, 6), dx, dy, dz));
  }
  g.add(mergedMesh(berries, mat(pal.berry, { roughness: 0.35, metalness: 0.1, envMapIntensity: 0.7 })));
  return g;
}

/** Flax: slender green blades fanning out, a pale blue flower at the centre. */
export function makeFlax(pal) {
  const g = new T.Group();
  for (let i = -3; i <= 3; i += 1) {
    const spike = cone(0.05, 0.9, pal.tree, i * 0.13, 0.45, 0, { roughness: 0.85 }, 8);
    spike.rotation.z = -i * 0.2;
    g.add(spike);
  }
  g.add(ball(0.07, '#a0b0e8', 0, 0.55, 0, { roughness: 0.5 }, 1, 1, 1, 10, 8));
  return g;
}

/** A canvas tent: a pyramid of pale canvas with a dark door. */
export function makeTent(pal) {
  const g = new T.Group();
  const canvas = { map: TEX.canvas.map, bumpMap: TEX.canvas.bump, bumpScale: 0.3, roughness: 0.95 };
  const tent = cone(1.5, 1.6, '#d9c9a0', 0, 0.8, 0, canvas, 16);
  tent.rotation.y = Math.PI / 4;
  tent.scale.z = 1.25;
  g.add(tent);
  const door = cone(0.5, 0.9, '#3a2a1a', 0, 0.45, 0.95, { roughness: 1 }, 12);
  door.rotation.y = Math.PI / 4;
  door.scale.z = 0.4;
  g.add(door);
  // A guy rope staked to the ground.
  const rope = cyl(0.012, 0.012, 1.4, '#c9b98a', 1.1, 0.5, 0.6, { roughness: 0.9 }, 6);
  rope.rotation.z = 0.9;
  g.add(rope);
  return g;
}

/** A campfire: stone ring, crossed logs, two flame cones, smoke puffs and
 *  rising embers. The renderer animates the smoke and embers by frame. */
export function makeFire(pal) {
  const g = new T.Group();
  for (let i = 0; i < 7; i += 1) {
    const a = (i / 7) * 6.28;
    g.add(ball(0.14, '#8a8a8a', Math.cos(a) * 0.55, 0.08, Math.sin(a) * 0.55, {}, 1, 0.7, 1));
  }
  // Fire logs: white tint, the bark texture carries the brown (a dark
  // tint multiplied over the bark map turns them near-black).
  const log1 = cyl(0.09, 0.09, 0.9, '#ffffff', 0, 0.12, 0, { map: TEX.bark.map, bumpMap: TEX.bark.bump, roughness: 0.95 }, 12);
  log1.rotation.z = Math.PI / 2;
  log1.rotation.y = 0.6;
  const log2 = cyl(0.09, 0.09, 0.9, '#ffffff', 0, 0.12, 0, { map: TEX.bark.map, bumpMap: TEX.bark.bump, roughness: 0.95 }, 12);
  log2.rotation.z = Math.PI / 2;
  log2.rotation.y = -0.6;
  g.add(log1, log2);
  const flame = cone(0.34, 0.9, pal.fire, 0, 0.55, 0, { emissive: pal.fire, emissiveIntensity: 1.2, roughness: 1 }, 16);
  const core = cone(0.18, 0.5, pal.fireCore, 0, 0.35, 0, { emissive: pal.fireCore, emissiveIntensity: 1.4, roughness: 1 }, 16);
  g.add(flame, core);
  // Smoke: three soft grey puffs that rise and fade with the frame.
  const smoke = [];
  for (let i = 0; i < 3; i += 1) {
    const puff = ball(0.28, '#c8c8c8', 0, 1.6 + i * 0.5, 0, { transparent: true, opacity: 0.28 });
    puff.castShadow = false;
    smoke.push(puff);
    g.add(puff);
  }
  // Embers: a small Points cloud that climbs out of the flames.
  const emberGeo = new T.BufferGeometry();
  const pos = new Float32Array(12 * 3);
  emberGeo.setAttribute('position', new T.BufferAttribute(pos, 3));
  const embers = new T.Points(emberGeo, new T.PointsMaterial({ color: 0xff8c2e, size: 0.09, transparent: true, opacity: 0.95 }));
  embers.frustumCulled = false;
  g.add(embers);
  const light = new T.PointLight(0xff9a40, 40, 26, 1.8);
  light.position.set(0, 1.2, 0);
  g.add(light);
  g.userData = { flame, core, smoke, embers, light };
  return g;
}

/** A snare trap: a flat ring with crossed cords. */
export function makeTrap() {
  const g = new T.Group();
  const ring = mesh(new T.TorusGeometry(0.5, 0.04, 10, 24), mat('#c9b98a', { roughness: 0.9 }));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.06;
  g.add(ring);
  const c1 = box(0.9, 0.03, 0.05, '#8a7a5a', 0, 0.06, 0, { roughness: 0.9 });
  c1.rotation.y = 0.6;
  const c2 = box(0.9, 0.03, 0.05, '#8a7a5a', 0, 0.06, 0, { roughness: 0.9 });
  c2.rotation.y = -0.6;
  g.add(c1, c2);
  return g;
}

/** A torch: a stick with a small flame. */
export function makeTorch(pal) {
  const g = new T.Group();
  g.add(cyl(0.05, 0.06, 0.9, '#5a3a22', 0, 0.45, 0, { map: TEX.bark.map, bumpMap: TEX.bark.bump, roughness: 0.95 }, 12));
  g.add(cone(0.14, 0.4, pal.fire, 0, 1.05, 0, { emissive: pal.fire, emissiveIntensity: 1.1, roughness: 1 }, 12));
  const light = new T.PointLight(0xff9a40, 10, 12, 1.8);
  light.position.set(0, 1.1, 0);
  g.add(light);
  return g;
}

/** A flying arrow: a thick dark shaft with a pale head, so it reads at a
 *  distance against the grass. */
export function makeArrow() {
  const g = new T.Group();
  // Longer, thicker, brighter than the old arrow: it must read as a streak
  // in flight at 1280x720, not a dot.
  const shaft = cyl(0.06, 0.06, 1.5, '#e8dcc0', 0, 0, 0, { map: TEX.wood.map, bumpMap: TEX.wood.bump, roughness: 0.7 }, 10);
  shaft.rotation.z = Math.PI / 2;
  const head = cone(0.08, 0.24, '#f4f0e8', 0.8, 0, 0, { roughness: 0.4, metalness: 0.3 }, 8);
  head.rotation.z = -Math.PI / 2;
  const fletch = cone(0.09, 0.26, '#e84a30', -0.75, 0, 0, { roughness: 0.9 }, 8);
  fletch.rotation.z = Math.PI / 2;
  g.add(shaft, head, fletch);
  return g;
}

/** A drifting cloud: three flattened white puffs, semi-transparent. */
export function makeCloud() {
  const g = new T.Group();
  const m = mat('#f4f0e8', { transparent: true, opacity: 0.75, roughness: 1, envMapIntensity: 0.2 });
  for (const [dx, dy, dz, r] of [[0, 0, 0, 6], [5, -0.5, 1, 4.5], [-5, -0.3, -1, 4], [1, 0.8, 0.5, 3.5]]) {
    const puff = mesh(new T.SphereGeometry(r, 16, 12), m, dx, dy, dz);
    puff.scale.y = 0.4;
    puff.castShadow = false;
    g.add(puff);
  }
  return g;
}

/** One grass tuft for the instanced ground cover: three crossed quads with
 *  UVs, so a painted blade texture (alpha-tested) can grow on them — the
 *  same 6 triangles as before, but each one now reads as seven blades. */
export function grassTuftGeometry() {
  const positions = [];
  const uvs = [];
  const quads = [
    // [x0, z0, x1, z1] — a quad standing up, leaning slightly.
    [-0.16, 0.02, 0.16, -0.06],
    [-0.1, -0.14, 0.12, 0.14],
    [0.02, 0.16, -0.04, -0.16],
  ];
  for (const [x0, z0, x1, z1] of quads) {
    const w = 0.34;
    // Two triangles: (x0,0,z0) (x1,0,z1) (x1+lean,0.62,z1) (x0+lean,0.62,z0).
    const lean = (x1 - x0) * 0.4;
    positions.push(
      x0 - w / 2, 0, z0, x1 + w / 2, 0, z1, x1 + lean + w / 2, 0.62, z1,
      x0 - w / 2, 0, z0, x1 + lean + w / 2, 0.62, z1, x0 + lean - w / 2, 0.62, z0,
    );
    uvs.push(0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1);
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.computeVertexNormals();
  return geo;
}

/** One wildflower: a small bud on a short stem, coloured per instance. */
export function flowerGeometry() {
  const stem = new T.CylinderGeometry(0.012, 0.012, 0.34, 8);
  stem.translate(0, 0.17, 0);
  const head = new T.SphereGeometry(0.075, 12, 8);
  head.translate(0, 0.38, 0);
  return mergeGeometries([stem, head]);
}

/** One mushroom: a cream stem and a rust-red cap, for the forest floor. */
export function mushroomStemGeometry() {
  const stem = new T.CylinderGeometry(0.05, 0.07, 0.3, 12);
  stem.translate(0, 0.15, 0);
  return stem;
}

export function mushroomCapGeometry() {
  const cap = new T.SphereGeometry(0.16, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2);
  cap.scale(1, 0.7, 1);
  cap.translate(0, 0.3, 0);
  return cap;
}

/** One fallen log: a mossy trunk lying on its side. */
export function logGeometry() {
  const log = new T.CylinderGeometry(0.28, 0.34, 3.2, 14);
  log.rotateZ(Math.PI / 2);
  return log;
}

function mergeGeometries(geos) {
  // Minimal merge for non-indexed parts: convert each to non-indexed,
  // concat position, normal, uv and (when present) color.
  const parts = geos.map((g) => (g.index ? g.toNonIndexed() : g));
  let total = 0;
  for (const p of parts) total += p.attributes.position.count;
  const positions = new Float32Array(total * 3);
  const normals = new Float32Array(total * 3);
  const uvs = new Float32Array(total * 2);
  const hasColor = parts.some((p) => p.attributes.color);
  const colors = hasColor ? new Float32Array(total * 3) : null;
  let off = 0;
  for (const p of parts) {
    positions.set(p.attributes.position.array, off * 3);
    if (p.attributes.normal) normals.set(p.attributes.normal.array, off * 3);
    if (p.attributes.uv) uvs.set(p.attributes.uv.array, off * 2);
    if (colors) {
      if (p.attributes.color) colors.set(p.attributes.color.array, off * 3);
      else colors.fill(1, off * 3, (off + p.attributes.position.count) * 3);
    }
    off += p.attributes.position.count;
  }
  const out = new T.BufferGeometry();
  out.setAttribute('position', new T.BufferAttribute(positions, 3));
  out.setAttribute('normal', new T.BufferAttribute(normals, 3));
  out.setAttribute('uv', new T.BufferAttribute(uvs, 2));
  if (colors) out.setAttribute('color', new T.BufferAttribute(colors, 3));
  return out;
}

/** Fill a geometry's color attribute with one colour (for merged parts). */
function paintGeo(geo, hex) {
  const c = new T.Color(hex);
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i += 1) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  geo.setAttribute('color', new T.BufferAttribute(arr, 3));
  return geo;
}
