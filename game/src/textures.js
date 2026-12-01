// Ember Range (3D) — procedural textures and PBR materials, all generated
// in code: no downloaded art, no external files. Every texture is painted
// on a canvas by a seeded RNG (mulberry32, fixed seed), so the same build
// always paints the same bark, fur, rock and grass — deterministic across
// runs, machines and screenshots. Materials are MeshStandardMaterial with
// roughness/metalness per surface, a bump map from the same canvas, and a
// modest env-map intensity so the procedural environment lights them.

const T = window.THREE;

// Fixed-seed RNG: the textures must not depend on call order or Math.random.
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(size) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  return c;
}

function texFromCanvas(canvas, srgb = true) {
  const tex = new T.CanvasTexture(canvas);
  tex.wrapS = T.RepeatWrapping;
  tex.wrapT = T.RepeatWrapping;
  if (srgb) tex.colorSpace = T.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Paint a canvas with a seeded RNG and return { map, bump, normal }
 *  textures. The normal map is a Sobel pass over the painted luminance,
 *  so every material gets real surface relief for free. */
const bumpToNormal = new WeakMap();
function paintTexture(size, painter, seed) {
  const rng = mulberry32(seed);
  const c = makeCanvas(size);
  const ctx = c.getContext('2d');
  painter(ctx, size, rng);
  const out = { map: texFromCanvas(c, true), bump: texFromCanvas(c, false), normal: normalFromCanvas(c, 1.6) };
  bumpToNormal.set(out.bump, out.normal);
  return out;
}

/** A tangent-space normal map from a canvas's luminance (Sobel, wrapped). */
function normalFromCanvas(canvas, strength) {
  const s = canvas.width;
  const src = canvas.getContext('2d').getImageData(0, 0, s, s).data;
  const out = document.createElement('canvas');
  out.width = s;
  out.height = s;
  const octx = out.getContext('2d');
  const img = octx.createImageData(s, s);
  const dst = img.data;
  const h = (x, y) => {
    const xx = ((x % s) + s) % s;
    const yy = ((y % s) + s) % s;
    const i = (yy * s + xx) * 4;
    return (src[i] * 0.3 + src[i + 1] * 0.59 + src[i + 2] * 0.11) / 255;
  };
  for (let y = 0; y < s; y += 1) {
    for (let x = 0; x < s; x += 1) {
      const dx = (h(x + 1, y) - h(x - 1, y)) * strength;
      const dy = (h(x, y + 1) - h(x, y - 1)) * strength;
      const inv = 1 / Math.sqrt(dx * dx + dy * dy + 1);
      const i = (y * s + x) * 4;
      dst[i] = Math.round((-dx * inv * 0.5 + 0.5) * 255);
      dst[i + 1] = Math.round((-dy * inv * 0.5 + 0.5) * 255);
      dst[i + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      dst[i + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  return texFromCanvas(out, false);
}

function speckle(ctx, size, rng, n, colors, rMin, rMax, alpha = 0.5) {
  for (let i = 0; i < n; i += 1) {
    ctx.globalAlpha = alpha * (0.4 + rng() * 0.6);
    ctx.fillStyle = colors[Math.floor(rng() * colors.length)];
    const r = rMin + rng() * (rMax - rMin);
    ctx.beginPath();
    ctx.arc(rng() * size, rng() * size, r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function streaks(ctx, size, rng, n, colors, vertical, wMin, wMax, lenMin, lenMax) {
  for (let i = 0; i < n; i += 1) {
    ctx.globalAlpha = 0.25 + rng() * 0.45;
    ctx.strokeStyle = colors[Math.floor(rng() * colors.length)];
    ctx.lineWidth = wMin + rng() * (wMax - wMin);
    const x = rng() * size;
    const y = rng() * size;
    const len = lenMin + rng() * (lenMax - lenMin);
    ctx.beginPath();
    ctx.moveTo(x, y);
    if (vertical) ctx.lineTo(x + (rng() - 0.5) * 6, y + len);
    else ctx.lineTo(x + len, y + (rng() - 0.5) * 6);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

function fillBase(ctx, size, color) {
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, size, size);
}

const TEX = {};
let built = false;

/** Build (once) and return the procedural texture set. */
export function getTextures() {
  if (built) return TEX;
  built = true;

  TEX.bark = paintTexture(256, (ctx, s, rng) => {
    fillBase(ctx, s, '#5a3a22');
    streaks(ctx, s, rng, 140, ['#3a2412', '#6a4a2e', '#7a5a38', '#2e1c0e'], true, 1, 5, 30, 140);
    // Moss creeping up the bark.
    speckle(ctx, s, rng, 130, ['#3e6b28', '#2f5c20', '#557a35'], 2, 8, 0.55);
    speckle(ctx, s, rng, 60, ['#2e1c0e', '#6a4a2e'], 1, 3, 0.5);
  }, 101);

  TEX.leaf = paintTexture(256, (ctx, s, rng) => {
    fillBase(ctx, s, '#3e7a2c');
    speckle(ctx, s, rng, 420, ['#4a8a35', '#2f6b22', '#5a9a40', '#6aa848'], 2, 9, 0.7);
    streaks(ctx, s, rng, 60, ['#2f6b22', '#4a8a35'], false, 1, 2, 10, 40);
  }, 102);

  TEX.fur = paintTexture(256, (ctx, s, rng) => {
    fillBase(ctx, s, '#8a6a42');
    streaks(ctx, s, rng, 420, ['#6a4a2e', '#a8855c', '#5c3a24', '#b89a6c'], true, 0.6, 2, 10, 50);
  }, 103);

  TEX.rock = paintTexture(256, (ctx, s, rng) => {
    fillBase(ctx, s, '#8a8a80');
    speckle(ctx, s, rng, 380, ['#6a6a60', '#a8a898', '#7a7a70', '#9a9a90'], 1, 7, 0.7);
    streaks(ctx, s, rng, 26, ['#5c5c54', '#6a6a60'], false, 1, 3, 16, 60);
  }, 104);

  TEX.wood = paintTexture(256, (ctx, s, rng) => {
    fillBase(ctx, s, '#6a4a2e');
    streaks(ctx, s, rng, 90, ['#4a3018', '#7a5a38', '#8a6a42'], false, 1, 3, 40, 200);
    speckle(ctx, s, rng, 36, ['#3a2412'], 1, 3, 0.6);
  }, 105);

  TEX.ground = paintTexture(512, (ctx, s, rng) => {
    fillBase(ctx, s, '#4a7a2e');
    speckle(ctx, s, rng, 1800, ['#3e6b28', '#5d8a3a', '#6a5a3c', '#557a35', '#436f2a'], 1, 8, 0.7);
    // Rotting leaf litter: sparse, LOW contrast — ground texture, not dirt
    // blotches (the old alpha 0.35-0.75 read as mud patches on screen).
    for (let i = 0; i < 120; i += 1) {
      ctx.globalAlpha = 0.1 + rng() * 0.1;
      ctx.fillStyle = ['#5c4a28', '#6a5a30'][Math.floor(rng() * 2)];
      ctx.beginPath();
      ctx.ellipse(rng() * s, rng() * s, 3 + rng() * 6, 2 + rng() * 3, rng() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    streaks(ctx, s, rng, 220, ['#3e6b28', '#5d8a3a'], false, 1, 2, 8, 30);
  }, 106);
  TEX.ground.map.repeat.set(48, 48);
  TEX.ground.bump.repeat.set(48, 48);
  TEX.ground.normal.repeat.set(48, 48);

  TEX.mushroomCap = paintTexture(128, (ctx, s, rng) => {
    fillBase(ctx, s, '#b05030');
    speckle(ctx, s, rng, 26, ['#f4f0e8', '#e8dcc0'], 2, 5, 0.9);
    speckle(ctx, s, rng, 60, ['#8a3a20', '#c85838'], 1, 4, 0.6);
  }, 107);

  TEX.canvas = paintTexture(128, (ctx, s, rng) => {
    fillBase(ctx, s, '#d9c9a0');
    streaks(ctx, s, rng, 50, ['#c9b98a', '#e8dcc0'], true, 1, 2, 20, 120);
    streaks(ctx, s, rng, 50, ['#c9b98a', '#e8dcc0'], false, 1, 2, 20, 120);
    speckle(ctx, s, rng, 60, ['#b8a87a', '#e8dcc0'], 1, 2, 0.4);
  }, 108);

  // Grass blades, painted MID-green so instance colours tint them:
  // transparent background, nine blades fanning out. Pale blades merge
  // into a solid white panel at distance; dark thin blades read as black
  // scribbles — mid-green is the balance.
  TEX.grassBlade = paintTexture(128, (ctx, s, rng) => {
    ctx.clearRect(0, 0, s, s);
    for (let i = 0; i < 9; i += 1) {
      const x0 = s * (0.06 + i * 0.11 + (rng() - 0.5) * 0.04);
      const lean = (rng() - 0.5) * s * 0.5;
      const w = 9 + rng() * 7;
      const grad = ctx.createLinearGradient(0, s, 0, 0);
      grad.addColorStop(0, '#6a9a48');
      grad.addColorStop(1, '#a8c888');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(x0 - w / 2, s);
      ctx.quadraticCurveTo(x0 + lean * 0.3, s * 0.5, x0 + lean, 2);
      ctx.quadraticCurveTo(x0 + lean * 0.3 + w * 0.4, s * 0.5, x0 + w / 2, s);
      ctx.closePath();
      ctx.fill();
    }
  }, 109);

  // Fern fronds: a central stem with leaflets, painted mid-green for
  // tinting (pale fronds glow as a white panel at dusk).
  TEX.fern = paintTexture(128, (ctx, s, rng) => {
    ctx.clearRect(0, 0, s, s);
    for (let f = 0; f < 3; f += 1) {
      const x0 = s * (0.2 + f * 0.3);
      const lean = (rng() - 0.5) * s * 0.4;
      ctx.strokeStyle = '#6a8a48';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x0, s);
      ctx.quadraticCurveTo(x0 + lean * 0.4, s * 0.5, x0 + lean, 4);
      ctx.stroke();
      ctx.fillStyle = '#7a9a58';
      for (let i = 0; i < 9; i += 1) {
        const t = i / 9;
        const y = s - t * (s - 6);
        const lx = x0 + lean * t * t;
        const lw = (1 - t) * 16 + 4;
        ctx.beginPath();
        ctx.ellipse(lx - lw * 0.5, y, lw * 0.5, 2.5, -0.5, 0, Math.PI * 2);
        ctx.ellipse(lx + lw * 0.5, y, lw * 0.5, 2.5, 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }, 110);

  // Mist: a soft radial puff for layered fog sprites.
  {
    const c = makeCanvas(128);
    const ctx = c.getContext('2d');
    const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.85)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.28)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    TEX.mist = texFromCanvas(c, false);
  }

  // Light shaft: a vertical gradient, transparent at the TOP (the cone
  // apex, up in the sky) and brightest at the BOTTOM rim, so the light
  // pools on the ground instead of painting a panel across the sky.
  // (CanvasTexture flipY: canvas top = v=1 = cone apex.)
  {
    const c = makeCanvas(64);
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, 0, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0)');
    grad.addColorStop(0.45, 'rgba(255,255,255,0.4)');
    grad.addColorStop(0.75, 'rgba(255,255,255,0.5)');
    grad.addColorStop(1, 'rgba(255,255,255,0.55)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    TEX.shaft = texFromCanvas(c, false);
  }

  return TEX;
}

// ---- PBR material factory (cached, shared) ----

const matCache = new Map();

/**
 * A PBR material: MeshStandardMaterial with roughness/metalness per surface.
 * `extra` may carry: map, bumpMap, bumpScale, roughness, metalness,
 * emissive, emissiveIntensity, transparent, opacity, alphaTest,
 * envMapIntensity, flatShading, side, color (tint, default white when a
 * map is set). The cache key covers every option, so shared materials stay
 * shared and draw state stays small.
 */
export function pbr(color, extra = {}) {
  const key = [
    color,
    extra.map ? `map:${extra.map.uuid}` : '',
    extra.bumpMap ? `bump:${extra.bumpMap.uuid}` : '',
    extra.roughness ?? 0.9,
    extra.metalness ?? 0,
    extra.emissive ?? '',
    extra.emissiveIntensity ?? 1,
    extra.transparent ?? false,
    extra.opacity ?? 1,
    extra.alphaTest ?? 0,
    extra.envMapIntensity ?? 0.4,
    extra.flatShading ?? false,
    extra.vertexColors ?? false,
    extra.normalMap ? `normal:${extra.normalMap.uuid}` : '',
    extra.side ?? 0,
  ].join('|');
  if (!matCache.has(key)) {
    const params = {
      color,
      roughness: extra.roughness ?? 0.9,
      metalness: extra.metalness ?? 0,
      emissive: extra.emissive ?? 0x000000,
      emissiveIntensity: extra.emissiveIntensity ?? 1,
      transparent: extra.transparent ?? false,
      opacity: extra.opacity ?? 1,
      envMapIntensity: extra.envMapIntensity ?? 0.4,
      flatShading: extra.flatShading ?? false,
      vertexColors: extra.vertexColors ?? false,
    };
    if (extra.map) params.map = extra.map;
    if (extra.bumpMap) {
      params.bumpMap = extra.bumpMap;
      params.bumpScale = extra.bumpScale ?? 0.5;
    }
    // A bump map always brings its matching normal map along.
    const normalTex = extra.normalMap ?? (extra.bumpMap ? bumpToNormal.get(extra.bumpMap) : null);
    if (normalTex) {
      params.normalMap = normalTex;
      params.normalScale = new T.Vector2(extra.normalScale ?? 1, extra.normalScale ?? 1);
    }
    if (extra.alphaTest) params.alphaTest = extra.alphaTest;
    if (extra.side) params.side = extra.side;
    matCache.set(key, new T.MeshStandardMaterial(params));
  }
  return matCache.get(key);
}
