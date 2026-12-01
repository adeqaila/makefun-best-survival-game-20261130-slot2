// Ember Range (3D) — the 2D overlay: vitals, day and score, the pack, the
// build menu, the title and end screens, floating pickup text projected from
// the 3D world, and the rain tint. Painted on a canvas laid over the
// WebGL canvas, in the same art as the world.

import { BUILD, FONT, THEME } from './config.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render3d.js';

const VIEW = { width: 1280, height: 720 };

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawBar(ctx, x, y, w, value, max, color, label) {
  const pal = THEME.palette;
  ctx.fillStyle = 'rgba(0,0,0,0.5)';
  roundRect(ctx, x, y, w, 18, 5);
  ctx.fill();
  ctx.fillStyle = color;
  roundRect(ctx, x + 2, y + 2, (w - 4) * (value / max), 14, 4);
  ctx.fill();
  ctx.fillStyle = pal.text;
  ctx.font = `bold 12px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`${label} ${Math.ceil(value)}`, x + 6, y + 13);
}

function drawHud(ctx, state, ui, world) {
  const pal = THEME.palette;
  const p = state.player;
  // Top-left vitals panel.
  ctx.fillStyle = 'rgba(20,16,10,0.72)';
  roundRect(ctx, 14, 14, 250, 96, 10);
  ctx.fill();
  ctx.strokeStyle = pal.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  drawBar(ctx, 24, 24, 230, p.hp, 100, pal.hp, '❤ Health');
  drawBar(ctx, 24, 48, 230, p.hunger, 100, pal.hunger, '🍖 Hunger');
  drawBar(ctx, 24, 72, 230, p.stamina, 100, pal.stamina, '⚡ Stamina');
  // Top-right day, clock and score.
  ctx.fillStyle = 'rgba(20,16,10,0.72)';
  roundRect(ctx, VIEW.width - 264, 14, 250, 96, 10);
  ctx.fill();
  ctx.strokeStyle = pal.panelEdge;
  ctx.stroke();
  ctx.fillStyle = pal.text;
  ctx.font = `bold 20px ${FONT}`;
  ctx.textAlign = 'left';
  ctx.fillText(`Day ${state.day}`, VIEW.width - 250, 40);
  const phaseName = world.phase();
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = pal.muted;
  ctx.fillText(`${phaseName[0].toUpperCase() + phaseName.slice(1)}  ·  Score ${state.score}`, VIEW.width - 250, 64);
  ctx.fillText(`🦌 ${state.deerHunted} hunted   🍲 ${state.mealsCooked} cooked`, VIEW.width - 250, 86);
  // Day arc: a small sun/moon travelling across, tucked beside the Day line.
  const frac = state.time / 150;
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(VIEW.width - 62, 34, 13, Math.PI, 0);
  ctx.stroke();
  ctx.fillStyle = phaseName === 'night' ? '#e8ecf4' : '#ffd23c';
  ctx.beginPath();
  ctx.arc(VIEW.width - 62 - 13 * Math.cos(frac * Math.PI), 34 - 13 * Math.sin(frac * Math.PI), 4, 0, 6.29);
  ctx.fill();
  // Hotbar: the pack, seven slots, the selected one lit.
  const items = [
    ['🪵', p.inv.wood, THEME.woodName],
    ['🪨', p.inv.stone, THEME.stoneName],
    ['🫐', p.inv.berry, THEME.berryName],
    ['🌿', p.inv.fiber, THEME.fiberName],
    ['🍖', p.inv.meat, THEME.meatName],
    ['🍲', p.inv.cooked, 'Cooked meal'],
    ['🏹', p.inv.arrows, 'Arrows'],
  ];
  const bw = 62;
  const bx0 = (VIEW.width - items.length * (bw + 6)) / 2;
  for (let i = 0; i < items.length; i += 1) {
    const bx = bx0 + i * (bw + 6);
    const by = VIEW.height - 74;
    ctx.fillStyle = p.selected === i ? 'rgba(255,210,60,0.28)' : 'rgba(20,16,10,0.72)';
    roundRect(ctx, bx, by, bw, 58, 8);
    ctx.fill();
    ctx.strokeStyle = p.selected === i ? '#ffd23c' : pal.panelEdge;
    ctx.lineWidth = p.selected === i ? 2.5 : 1.5;
    ctx.stroke();
    ctx.font = '24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(items[i][0], bx + bw / 2, by + 28);
    ctx.fillStyle = pal.text;
    ctx.font = `bold 14px ${FONT}`;
    ctx.fillText(String(items[i][1]), bx + bw / 2, by + 48);
    ctx.fillStyle = pal.muted;
    ctx.font = `10px ${FONT}`;
    ctx.fillText(`${i + 1}`, bx + 8, by + 12);
  }
  // Objective line and controls hint, bottom row above the hotbar — hidden
  // while the build menu is open, since the menu has its own instruction.
  if (!ui.buildMenu) {
    ctx.fillStyle = 'rgba(20,16,10,0.6)';
    roundRect(ctx, 14, VIEW.height - 118, 430, 28, 8);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.font = `14px ${FONT}`;
    ctx.textAlign = 'left';
    const goal = phaseName === 'night'
      ? 'Night: stay by the fire — coyotes hunt in the dark.'
      : state.fires.length === 0
        ? 'Gather oak + granite, then press B to build a campfire.'
        : 'Hunt deer with the bow — right-click to loose an arrow.';
    ctx.fillText(goal, 26, VIEW.height - 99);
    const hint = 'WASD move · Mouse aim · Click chop · Right-click shoot · B build · F eat · C cook · E sleep · R feed fire';
    ctx.font = `12px ${FONT}`;
    ctx.textAlign = 'right';
    const hintW = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(20,16,10,0.6)';
    roundRect(ctx, VIEW.width - 16 - hintW - 16, VIEW.height - 118, hintW + 16, 28, 8);
    ctx.fill();
    ctx.fillStyle = pal.text;
    ctx.fillText(hint, VIEW.width - 24, VIEW.height - 99);
  }
}

function drawCrosshair(ctx) {
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  ctx.strokeStyle = 'rgba(255,255,255,0.85)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 10, cy);
  ctx.lineTo(cx - 3, cy);
  ctx.moveTo(cx + 3, cy);
  ctx.lineTo(cx + 10, cy);
  ctx.moveTo(cx, cy - 10);
  ctx.lineTo(cx, cy - 3);
  ctx.moveTo(cx, cy + 3);
  ctx.lineTo(cx, cy + 10);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255,255,255,0.9)';
  ctx.beginPath();
  ctx.arc(cx, cy, 1.5, 0, 6.29);
  ctx.fill();
}

function drawBuildMenu(ctx, state, ui) {
  if (!ui.buildMenu) return;
  const pal = THEME.palette;
  const cards = [
    { kind: 'fire', label: 'Campfire', cost: '5 wood · 3 stone', desc: 'Light, warmth, cook here' },
    { kind: 'shelter', label: 'Canvas tent', cost: '8 wood · 4 fiber', desc: 'Sleep the night away' },
    { kind: 'trap', label: 'Snare trap', cost: '3 wood', desc: 'Catches rabbits overnight' },
    { kind: 'torch', label: 'Torch', cost: '1 wood · 1 fiber', desc: 'A light that travels' },
    { kind: 'arrows', label: 'Arrows ×5', cost: '2 wood · 1 fiber', desc: 'For the bow' },
  ];
  const cw = 210;
  const ch = 92;
  const x0 = (VIEW.width - cards.length * (cw + 10)) / 2;
  const y0 = VIEW.height - 190;
  ui.buildCards = [];
  for (let i = 0; i < cards.length; i += 1) {
    const x = x0 + i * (cw + 10);
    const can = (() => {
      const inv = state.player.inv;
      const recipe = BUILD[cards[i].kind];
      return (recipe.wood ?? 0) <= inv.wood && (recipe.stone ?? 0) <= inv.stone && (recipe.fiber ?? 0) <= inv.fiber;
    })();
    ctx.fillStyle = can ? 'rgba(30,24,14,0.92)' : 'rgba(30,24,14,0.6)';
    roundRect(ctx, x, y0, cw, ch, 10);
    ctx.fill();
    ctx.strokeStyle = can ? '#ffd23c' : pal.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = pal.text;
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(`${i + 1} · ${cards[i].label}`, x + 12, y0 + 24);
    ctx.fillStyle = can ? pal.muted : '#a86a5a';
    ctx.font = `13px ${FONT}`;
    ctx.fillText(cards[i].cost, x + 12, y0 + 46);
    ctx.fillText(cards[i].desc, x + 12, y0 + 68);
    ui.buildCards.push({ x, y: y0, w: cw, h: ch, kind: cards[i].kind });
  }
  ctx.fillStyle = pal.text;
  ctx.font = `14px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Click a card, then click the ground to build it', VIEW.width / 2, y0 - 12);
}

function drawFloats(ctx, state, project) {
  ctx.font = `bold 15px ${FONT}`;
  ctx.textAlign = 'center';
  for (const f of state.floats) {
    const s = project(f.x, f.y, 2.5 - (1.2 - f.life) * 1.5);
    if (!s.visible) continue;
    ctx.globalAlpha = Math.min(1, f.life);
    ctx.fillStyle = '#fff2c8';
    ctx.fillText(f.text, s.x, s.y);
  }
  ctx.globalAlpha = 1;
}

function drawStorm(ctx, state) {
  if (state.storm <= 0.05) return;
  ctx.fillStyle = `rgba(110,130,160,${state.storm * 0.18})`;
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
}

function drawTitle(ctx, best) {
  ctx.fillStyle = 'rgba(20,14,8,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffd23c';
  ctx.font = `bold 84px ${FONT}`;
  ctx.fillText(THEME.name.toUpperCase(), VIEW.width / 2, 250);
  ctx.fillStyle = THEME.palette.text;
  ctx.font = `italic 26px ${FONT}`;
  ctx.fillText(THEME.tagline, VIEW.width / 2, 296);
  ctx.font = `17px ${FONT}`;
  ctx.fillStyle = THEME.palette.muted;
  ctx.fillText(`${THEME.hero} — hunt deer with the bow, keep the fire lit, live to see dawn.`, VIEW.width / 2, 340);
  ctx.fillStyle = THEME.palette.text;
  ctx.font = `bold 20px ${FONT}`;
  ctx.fillText('Press Space or click to start', VIEW.width / 2, 420);
  ctx.font = `15px ${FONT}`;
  ctx.fillStyle = THEME.palette.muted;
  ctx.fillText('WASD move · Mouse aim · Click chop & gather · Right-click shoot bow · B build · F eat · C cook · E sleep · R feed fire', VIEW.width / 2, 460);
  if (best > 0) {
    ctx.fillStyle = '#ffd23c';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText(`Best run: ${best} day${best === 1 ? '' : 's'}`, VIEW.width / 2, 500);
  }
}

function drawPaused(ctx) {
  ctx.fillStyle = 'rgba(20,14,8,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = THEME.palette.text;
  ctx.font = `bold 44px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('Paused', VIEW.width / 2, 340);
  ctx.font = `16px ${FONT}`;
  ctx.fillStyle = THEME.palette.muted;
  ctx.fillText('Press P to keep riding.', VIEW.width / 2, 380);
}

function drawOver(ctx, state, best) {
  ctx.fillStyle = 'rgba(20,10,8,0.72)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  ctx.fillStyle = '#ff6b4a';
  ctx.font = `bold 52px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.fillText('The forest took you.', VIEW.width / 2, 300);
  ctx.fillStyle = THEME.palette.text;
  ctx.font = `20px ${FONT}`;
  ctx.fillText(`You survived ${state.day} day${state.day === 1 ? '' : 's'} — score ${state.score}.`, VIEW.width / 2, 350);
  ctx.fillStyle = THEME.palette.muted;
  ctx.font = `16px ${FONT}`;
  ctx.fillText(`Best run: ${best} day${best === 1 ? '' : 's'} · Press Space to ride again.`, VIEW.width / 2, 390);
}

/** Paint the whole overlay for one frame. The 3D scene is already on the
 *  canvas beneath; this only adds the interface. */
export function drawHud2D(ctx, state, screen, ui, world, best, project) {
  ctx.clearRect(0, 0, VIEW.width, VIEW.height);
  if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) {
    drawHud(ctx, state, ui, world);
    drawCrosshair(ctx);
    drawBuildMenu(ctx, state, ui);
  }
  drawFloats(ctx, state, project);
  drawStorm(ctx, state);
  if (screen === SCREEN_TITLE) drawTitle(ctx, best);
  else if (screen === SCREEN_PAUSED) drawPaused(ctx);
  else if (screen === SCREEN_OVER) drawOver(ctx, state, best);
}
