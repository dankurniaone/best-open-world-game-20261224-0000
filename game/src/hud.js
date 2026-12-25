// Saltmere Vale: everything drawn over the world. Quest tracker, round minimap,
// hearts and stamina, the parchment full map, title and help screens, dialogue
// and banners. Text is sized to stay readable when a screenshot shrinks to
// thumbnail width: nothing important is smaller than 13 pixels.

import { WORLD, LANDMARKS, clamp, dist, FONT_DISPLAY, FONT_UI } from './config.js';
import { objectiveFor, questGiver, QUEST_COUNT } from './quests.js';
import { nightFactor } from './render.js';

function panel(g, x, y, w, h, fill = 'rgba(30,26,20,0.88)', stroke = 'rgba(255,220,150,0.4)') {
  g.fillStyle = fill;
  g.beginPath();
  g.roundRect(x, y, w, h, 14);
  g.fill();
  g.strokeStyle = stroke;
  g.lineWidth = 1.8;
  g.stroke();
}

function wrapText(g, text, maxWidth) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (g.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = trial;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function phaseName(timeOfDay) {
  if (timeOfDay < 0.08) return 'Dawn';
  if (timeOfDay < 0.36) return 'Morning';
  if (timeOfDay < 0.46) return 'Afternoon';
  if (timeOfDay < 0.55) return 'Sunset';
  if (timeOfDay < 0.64) return 'Dusk';
  if (timeOfDay < 0.9) return 'Night';
  return 'Before dawn';
}

function drawHeart(g, x, y, size, filled) {
  g.save();
  g.translate(x, y);
  g.scale(size / 20, size / 20);
  g.beginPath();
  g.moveTo(0, 7);
  g.bezierCurveTo(-13, -4, -8, -14, 0, -7);
  g.bezierCurveTo(8, -14, 13, -4, 0, 7);
  g.fillStyle = filled ? '#e5534b' : 'rgba(255,255,255,0.22)';
  g.fill();
  g.strokeStyle = filled ? '#8c2b26' : 'rgba(255,255,255,0.4)';
  g.lineWidth = 1.8;
  g.stroke();
  if (filled) {
    g.fillStyle = 'rgba(255,255,255,0.55)';
    g.beginPath(); g.arc(-4, -6, 2.6, 0, Math.PI * 2); g.fill();
  }
  g.restore();
}

function drawCoin(g, x, y, r) {
  const grad = g.createRadialGradient(x - r * 0.3, y - r * 0.3, 1, x, y, r);
  grad.addColorStop(0, '#ffe9a8');
  grad.addColorStop(1, '#d99a26');
  g.fillStyle = grad;
  g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#9c6f14';
  g.lineWidth = 1.8;
  g.stroke();
  g.fillStyle = '#9c6f14';
  g.font = `900 ${r * 1.15}px ${FONT_UI}`;
  g.textAlign = 'center';
  g.fillText('S', x, y + r * 0.42);
}

function drawShardIcon(g, x, y, r) {
  g.fillStyle = '#9be7ff';
  g.beginPath();
  g.moveTo(x, y - r); g.lineTo(x + r * 0.55, y); g.lineTo(x, y + r); g.lineTo(x - r * 0.55, y);
  g.closePath(); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(x - r * 0.16, y - r * 0.34, r * 0.16, 0, Math.PI * 2); g.fill();
}

// ---- quest tracker, top-left ------------------------------------------------------

function drawQuestTracker(g, state) {
  const objective = objectiveFor(state);
  const x = 18;
  const y = 18;
  const w = 408;
  g.font = `600 17.5px ${FONT_UI}`;
  const lines = objective ? wrapText(g, objective.text, w - 36) : ['Every errand done. The vale is yours to roam.'];
  const h = 96 + lines.length * 24;
  panel(g, x, y, w, h);
  // Gold ribbon down the left edge.
  g.fillStyle = '#e8a13c';
  g.beginPath();
  g.roundRect(x, y, 7, h, 3);
  g.fill();
  g.textAlign = 'left';
  g.fillStyle = '#ffcf7a';
  g.font = `800 14.5px ${FONT_UI}`;
  const questLabel = objective
    ? `QUEST ${state.quest.idx + 1} OF ${QUEST_COUNT} · ${questGiver(state).toUpperCase()}`
    : 'FREE ROAM';
  g.fillText(questLabel, x + 20, y + 30);
  g.fillStyle = '#fff7e6';
  g.font = `800 27px ${FONT_DISPLAY}`;
  g.fillText(objective ? objective.title : 'Saltmere Vale', x + 20, y + 64);
  g.font = `600 17.5px ${FONT_UI}`;
  g.fillStyle = '#f3e9d2';
  lines.forEach((line, i) => g.fillText(line, x + 20, y + 92 + i * 24));
  if (objective) {
    const metres = Math.round(dist(state.player.x, state.player.y, objective.x, objective.y) / 10);
    const label = `${metres} m · follow the gold light`;
    g.font = `700 15.5px ${FONT_UI}`;
    const tw = g.measureText(label).width + 22;
    g.fillStyle = 'rgba(232,161,60,0.92)';
    g.beginPath();
    g.roundRect(x + 20, y + h - 6, tw, 30, 15);
    g.fill();
    g.fillStyle = '#3a2808';
    g.fillText(label, x + 31, y + h + 14.5);
  }
}

// ---- minimap, top-right --------------------------------------------------------------

function drawMinimap(g, state, view) {
  const r = 94;
  const cx = view.w - r - 20;
  const cy = r + 20;
  const scale = (r * 2) / 1150; // world units across the dial
  const p = state.player;
  g.save();
  // Brass rim and shadow.
  g.fillStyle = 'rgba(20,16,10,0.45)';
  g.beginPath(); g.arc(cx + 3, cy + 5, r + 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#8a6a34';
  g.beginPath(); g.arc(cx, cy, r + 7, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#c9a44a';
  g.beginPath(); g.arc(cx, cy, r + 3.5, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.clip();
  // The same terrain picture as the ground, centred on the player.
  g.drawImage(
    state.world.terrain,
    cx - p.x * scale, cy - p.y * scale,
    WORLD.width * scale, WORLD.height * scale,
  );
  const toMap = (x, y) => [cx + (x - p.x) * scale, cy + (y - p.y) * scale];
  // Dotted road route to the objective.
  if (state.route.length > 1) {
    g.strokeStyle = '#c93b3b';
    g.lineWidth = 3.4;
    g.setLineDash([2, 7]);
    g.lineCap = 'round';
    g.beginPath();
    state.route.forEach((pt, i) => {
      const [mx, my] = toMap(pt.x, pt.y);
      if (i === 0) g.moveTo(mx, my); else g.lineTo(mx, my);
    });
    g.stroke();
    g.setLineDash([]);
  }
  // Landmark pins: gold once discovered, pale question before.
  for (const lm of LANDMARKS) {
    const [mx, my] = toMap(lm.x, lm.y);
    if (Math.hypot(mx - cx, my - cy) > r - 8) continue;
    const found = state.discovered.includes(lm.id);
    g.fillStyle = found ? '#ffd34d' : 'rgba(255,255,255,0.75)';
    g.strokeStyle = 'rgba(60,44,16,0.85)';
    g.lineWidth = 1.6;
    g.beginPath(); g.arc(mx, my, 5.5, 0, Math.PI * 2); g.fill(); g.stroke();
  }
  const objective = objectiveFor(state);
  if (objective) {
    let [ox, oy] = toMap(objective.x, objective.y);
    const d = Math.hypot(ox - cx, oy - cy);
    if (d > r - 14) {
      ox = cx + ((ox - cx) / d) * (r - 14);
      oy = cy + ((oy - cy) / d) * (r - 14);
    }
    const pulse = 7 + Math.sin(state.t * 5) * 2;
    g.fillStyle = '#ffd34d';
    g.strokeStyle = '#8a6a1a';
    g.lineWidth = 2.2;
    g.beginPath();
    g.moveTo(ox, oy - pulse);
    g.lineTo(ox + pulse * 0.72, oy);
    g.lineTo(ox, oy + pulse);
    g.lineTo(ox - pulse * 0.72, oy);
    g.closePath(); g.fill(); g.stroke();
  }
  // Player arrow, pointing the way they face or drive.
  const vehicle = state.player.inVehicle
    ? state.vehicles.find((v) => v.id === state.player.inVehicle)
    : null;
  const heading = vehicle ? vehicle.angle : Math.atan2(state.player.vy, state.player.vx || state.player.face);
  g.save();
  g.translate(cx, cy);
  g.rotate(Number.isFinite(heading) ? heading : 0);
  g.fillStyle = '#ffffff';
  g.strokeStyle = '#20303c';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(13, 0); g.lineTo(-8, -8); g.lineTo(-4, 0); g.lineTo(-8, 8);
  g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.restore();
  // Compass letter and the map hint under the dial.
  g.fillStyle = '#fff7e6';
  g.strokeStyle = 'rgba(60,44,16,0.9)';
  g.lineWidth = 3.4;
  g.font = `900 16px ${FONT_UI}`;
  g.textAlign = 'center';
  g.strokeText('N', cx, cy - r + 22);
  g.fillText('N', cx, cy - r + 22);
  panel(g, cx - 88, cy + r + 14, 176, 27, 'rgba(30,26,20,0.78)');
  g.fillStyle = '#f3e9d2';
  g.font = `700 13.5px ${FONT_UI}`;
  g.fillText(`M · map · ${state.discovered.length}/${LANDMARKS.length} places`, cx, cy + r + 32);
}

// ---- bars and purse ---------------------------------------------------------------------

function drawStatus(g, state, view) {
  const p = state.player;
  const x = 18;
  const baseY = view.h - 96;
  panel(g, x, baseY, 300, 78);
  for (let i = 0; i < p.maxHp; i++) {
    drawHeart(g, x + 28 + i * 30, baseY + 26, 24, i < p.hp);
  }
  g.textAlign = 'left';
  g.fillStyle = '#ffcf7a';
  g.font = `800 14px ${FONT_UI}`;
  g.fillText(`LEVEL ${p.level}`, x + 196, baseY + 31);
  // Stamina, green; XP, violet, under it.
  const bar = (y, frac, color, label) => {
    g.fillStyle = 'rgba(255,255,255,0.16)';
    g.beginPath(); g.roundRect(x + 18, y, 264, 11, 5.5); g.fill();
    g.fillStyle = color;
    if (frac > 0.01) {
      g.beginPath(); g.roundRect(x + 18, y, 264 * clamp(frac, 0, 1), 11, 5.5); g.fill();
    }
    g.fillStyle = 'rgba(255,247,230,0.92)';
    g.font = `700 10.5px ${FONT_UI}`;
    g.fillText(label, x + 24, y + 9.5);
  };
  bar(baseY + 42, p.stamina, p.stamina > 0.25 ? '#7fc24f' : '#e8a13c', p.hasBoots ? 'STAMINA · SPRINT BOOTS' : 'STAMINA · SHIFT TO SPRINT');
  const need = 60 + (p.level - 1) * 45;
  bar(baseY + 59, p.xp / need, '#9a7fd4', 'EXPERIENCE');

  // Purse and shards, bottom-right; speedometer above them while driving.
  const pw = 196;
  const px = view.w - pw - 18;
  const py = view.h - 96;
  panel(g, px, py, pw, 78);
  drawCoin(g, px + 30, py + 27, 13);
  g.fillStyle = '#fff7e6';
  g.font = `800 21px ${FONT_UI}`;
  g.textAlign = 'left';
  g.fillText(String(p.coins), px + 52, py + 35);
  g.font = `600 12.5px ${FONT_UI}`;
  g.fillStyle = '#d8c9a8';
  g.fillText('coins', px + 52 + g.measureText(String(p.coins)).width + 22, py + 34);
  drawShardIcon(g, px + 30, py + 59, 12);
  g.fillStyle = '#fff7e6';
  g.font = `800 19px ${FONT_UI}`;
  const held = state.shardsTaken.filter(Boolean).length;
  g.fillText(`${held} / 8`, px + 52, py + 66);
  g.font = `600 12.5px ${FONT_UI}`;
  g.fillStyle = '#d8c9a8';
  g.fillText('star shards', px + 112, py + 65);

  if (p.inVehicle) {
    const vehicle = state.vehicles.find((v) => v.id === p.inVehicle);
    const kmh = Math.round(Math.abs(vehicle.speed) * 0.16);
    panel(g, px, py - 74, pw, 62, 'rgba(90,26,26,0.82)', 'rgba(255,180,140,0.5)');
    g.textAlign = 'left';
    g.fillStyle = '#ffd9c9';
    g.font = `700 12.5px ${FONT_UI}`;
    g.fillText(vehicle.name.toUpperCase(), px + 16, py - 50);
    g.fillStyle = '#ffffff';
    g.font = `900 30px ${FONT_UI}`;
    g.fillText(`${kmh}`, px + 16, py - 20);
    g.font = `700 14px ${FONT_UI}`;
    g.fillStyle = '#ffd9c9';
    const numW = g.measureText(String(kmh)).width;
    g.font = `900 30px ${FONT_UI}`;
    const bigW = g.measureText(String(kmh)).width;
    g.font = `700 14px ${FONT_UI}`;
    g.fillText('km/h · E to hop out', px + 24 + Math.max(numW, bigW), py - 20);
  }
}

function drawClock(g, state, view) {
  const label = `Day ${state.day} · ${phaseName(state.timeOfDay)}`;
  g.font = `700 15px ${FONT_UI}`;
  const tw = g.measureText(label).width;
  const w = tw + 58;
  const x = view.w / 2 - w / 2;
  const y = 16;
  panel(g, x, y, w, 36, 'rgba(30,26,20,0.68)');
  const night = nightFactor(state.timeOfDay);
  const ix = x + 24;
  const iy = y + 18;
  if (night > 0.5) {
    g.fillStyle = '#f6f0d6';
    g.beginPath(); g.arc(ix, iy, 10, 0, Math.PI * 2); g.fill();
    g.fillStyle = 'rgba(30,26,20,0.9)';
    g.beginPath(); g.arc(ix + 5, iy - 3, 8.4, 0, Math.PI * 2); g.fill();
  } else {
    g.fillStyle = state.timeOfDay > 0.42 ? '#ff9a4d' : '#ffd34d';
    g.beginPath(); g.arc(ix, iy, 9, 0, Math.PI * 2); g.fill();
    g.strokeStyle = 'rgba(255,211,77,0.8)';
    g.lineWidth = 2.4;
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + state.t * 0.2;
      g.beginPath();
      g.moveTo(ix + Math.cos(a) * 12, iy + Math.sin(a) * 12);
      g.lineTo(ix + Math.cos(a) * 15.5, iy + Math.sin(a) * 15.5);
      g.stroke();
    }
  }
  g.fillStyle = '#fff7e6';
  g.textAlign = 'left';
  g.fillText(label, x + 44, y + 24);
}

function drawControlsHint(g, state, view) {
  const driving = !!state.player.inVehicle;
  const label = driving
    ? 'W drive · A D steer · S brake · E hop out · M map'
    : 'WASD move · Shift sprint · Space talk · E cart or boat · M map · H help';
  g.font = `600 14.5px ${FONT_UI}`;
  const tw = g.measureText(label).width + 36;
  const x = view.w / 2 - tw / 2;
  const y = view.h - 46;
  panel(g, x, y, tw, 32, 'rgba(24,22,18,0.66)', 'rgba(255,220,150,0.28)');
  g.fillStyle = '#f3e9d2';
  g.textAlign = 'center';
  g.fillText(label, view.w / 2, y + 21.5);
}

// Location pill under the clock, and the big centre banner for discoveries.
function drawBanners(g, state, view) {
  if (state.t < state.locationUntil) {
    const fade = clamp((state.locationUntil - state.t) / 0.7, 0, 1);
    g.save();
    g.globalAlpha = Math.min(1, fade + 0.25);
    g.font = `800 24px ${FONT_DISPLAY}`;
    const tw = g.measureText(state.location).width + 52;
    const x = view.w / 2 - tw / 2;
    panel(g, x, 62, tw, 42, 'rgba(38,32,22,0.72)', 'rgba(255,211,77,0.55)');
    g.fillStyle = '#ffe9b8';
    g.textAlign = 'center';
    g.fillText(state.location, view.w / 2, 91);
    g.restore();
  }
  if (state.banner && state.t < state.banner.until) {
    const remaining = state.banner.until - state.t;
    const alpha = clamp(Math.min(remaining / 0.6, 1), 0, 1);
    g.save();
    g.globalAlpha = alpha;
    g.font = `600 16px ${FONT_UI}`;
    const subLines = wrapText(g, state.banner.sub, 560);
    const w = 580;
    const h = 74 + subLines.length * 22;
    const x = view.w / 2 - w / 2;
    const y = view.h * 0.17;
    panel(g, x, y, w, h, 'rgba(34,28,18,0.86)', 'rgba(255,211,77,0.75)');
    g.fillStyle = '#ffd34d';
    g.font = `900 27px ${FONT_DISPLAY}`;
    g.textAlign = 'center';
    g.fillText(state.banner.title, view.w / 2, y + 42);
    g.fillStyle = '#fff3da';
    g.font = `600 16px ${FONT_UI}`;
    subLines.forEach((line, i) => g.fillText(line, view.w / 2, y + 70 + i * 22));
    g.restore();
  }
}

// An arrow pinned to the screen edge when the objective is off-screen.
function drawEdgeArrow(g, state, view) {
  const objective = objectiveFor(state);
  if (!objective) return;
  const sx = (objective.x - view.camX) * view.zoom + view.w / 2;
  const sy = (objective.y - view.camY) * view.zoom + view.h / 2;
  const margin = 74;
  if (sx > margin && sx < view.w - margin && sy > margin && sy < view.h - margin) return;
  let ex = clamp(sx, margin, view.w - margin);
  let ey = clamp(sy, margin + 40, view.h - 196);
  if (ex < 456 && ey < 240) ey = 248; // keep clear of the quest tracker
  if (ex > view.w - 270 && ey < 300) ey = 306; // keep clear of the minimap
  const angle = Math.atan2(sy - ey, sx - ex);
  const metres = Math.round(dist(state.player.x, state.player.y, objective.x, objective.y) / 10);
  g.save();
  g.translate(ex, ey);
  g.rotate(angle);
  g.fillStyle = '#ffd34d';
  g.strokeStyle = '#8a6a1a';
  g.lineWidth = 2.4;
  g.beginPath();
  g.moveTo(48, 0); g.lineTo(-24, -28); g.lineTo(-10, 0); g.lineTo(-24, 28);
  g.closePath(); g.fill(); g.stroke();
  g.restore();
  g.font = `800 20px ${FONT_UI}`;
  const label = `${metres} m to goal`;
  const tw = g.measureText(label).width + 18;
  panel(g, ex - tw / 2, ey + 38, tw, 36, 'rgba(34,28,18,0.85)', 'rgba(255,211,77,0.65)');
  g.fillStyle = '#ffe9b8';
  g.textAlign = 'center';
  g.fillText(label, ex, ey + 63);
}

export function drawHud(g, state, view) {
  drawQuestTracker(g, state);
  drawMinimap(g, state, view);
  drawClock(g, state, view);
  drawStatus(g, state, view);
  drawControlsHint(g, state, view);
  drawBanners(g, state, view);
  drawEdgeArrow(g, state, view);
}

export function drawDialogue(g, state, view) {
  const { name, text } = state.dialogue;
  const w = Math.min(720, view.w - 80);
  g.font = `600 18px ${FONT_UI}`;
  const lines = wrapText(g, text, w - 48);
  const h = 58 + lines.length * 25;
  const x = view.w / 2 - w / 2;
  const y = view.h - h - 96;
  panel(g, x, y, w, h, 'rgba(30,26,20,0.92)', 'rgba(255,211,77,0.65)');
  g.fillStyle = '#e8a13c';
  g.beginPath();
  g.roundRect(x + 18, y - 15, g.measureText(name).width + 96, 30, 15);
  g.fill();
  g.fillStyle = '#33230a';
  g.font = `800 15.5px ${FONT_UI}`;
  g.textAlign = 'left';
  g.fillText(name, x + 34, y + 5.5);
  g.fillStyle = '#fff7e6';
  g.font = `600 18px ${FONT_UI}`;
  lines.forEach((line, i) => g.fillText(line, x + 24, y + 44 + i * 25));
}

// ---- the parchment full map ------------------------------------------------------------

const MAP_LABEL_OFFSET = {
  village: [0, 30], windmill: [0, -24], pinewatch: [6, -22], falls: [0, -24],
  castle: [0, -26], observatory: [-8, -24], shrine: [10, -24], harbor: [0, 32],
  lighthouse: [-16, 30],
};

export function drawFullMap(g, state, view) {
  g.fillStyle = 'rgba(16,20,26,0.72)';
  g.fillRect(0, 0, view.w, view.h);
  const mw = Math.min(1040, view.w - 70);
  const mh = Math.min(672, view.h - 40);
  const mx = view.w / 2 - mw / 2;
  const my = view.h / 2 - mh / 2;
  // Parchment with a darker burnt edge and a stitched inner border.
  const parch = g.createRadialGradient(view.w / 2, view.h / 2, 120, view.w / 2, view.h / 2, mw * 0.72);
  parch.addColorStop(0, '#f4e6c4');
  parch.addColorStop(0.8, '#ecd9ac');
  parch.addColorStop(1, '#d9bc82');
  g.fillStyle = parch;
  g.beginPath();
  g.roundRect(mx, my, mw, mh, 18);
  g.fill();
  g.strokeStyle = '#8a6a34';
  g.lineWidth = 4;
  g.stroke();
  g.strokeStyle = 'rgba(138,106,52,0.65)';
  g.lineWidth = 2;
  g.setLineDash([7, 6]);
  g.beginPath();
  g.roundRect(mx + 14, my + 14, mw - 28, mh - 28, 12);
  g.stroke();
  g.setLineDash([]);

  g.fillStyle = '#5d430a';
  g.font = `900 34px ${FONT_DISPLAY}`;
  g.textAlign = 'center';
  g.fillText('Saltmere Vale', view.w / 2, my + 50);
  g.font = `italic 600 15.5px ${FONT_DISPLAY}`;
  g.fillStyle = '#7a5c22';
  g.fillText('roads are fast, grass is slow, and the gold light is your errand', view.w / 2, my + 74);

  const mapX = mx + 36;
  const mapY = my + 84;
  const mapW = mw - 72;
  const mapH = mh - 168;
  const scale = Math.min(mapW / WORLD.width, mapH / WORLD.height);
  const drawnW = WORLD.width * scale;
  const drawnH = WORLD.height * scale;
  const ox = mapX + (mapW - drawnW) / 2;
  const oy = mapY + (mapH - drawnH) / 2;
  const toMap = (x, y) => [ox + x * scale, oy + y * scale];

  g.save();
  g.beginPath();
  g.roundRect(ox, oy, drawnW, drawnH, 12);
  g.clip();
  g.drawImage(state.world.terrain, ox, oy, drawnW, drawnH);
  g.fillStyle = 'rgba(244,230,196,0.22)';
  g.fillRect(ox, oy, drawnW, drawnH);
  // Dotted red route along real roads to the objective.
  if (state.route.length > 1) {
    g.strokeStyle = '#b03a2e';
    g.lineWidth = 4;
    g.setLineDash([1, 11]);
    g.lineCap = 'round';
    g.beginPath();
    state.route.forEach((pt, i) => {
      const [px, py] = toMap(pt.x, pt.y);
      if (i === 0) g.moveTo(px, py); else g.lineTo(px, py);
    });
    g.stroke();
    g.setLineDash([]);
  }
  g.restore();
  g.strokeStyle = 'rgba(122,92,34,0.8)';
  g.lineWidth = 2.4;
  g.beginPath();
  g.roundRect(ox, oy, drawnW, drawnH, 12);
  g.stroke();

  // Region names written across the land, the way old maps do it.
  g.fillStyle = 'rgba(70,54,26,0.78)';
  g.font = `italic 800 17px ${FONT_DISPLAY}`;
  const regions = [
    ['PINEWOOD', 560, 1010], ['THE SNOWY PEAK', 430, 300], ['GOLDEN WHEATFIELDS', 2320, 1040],
    ['RED DUNES', 3120, 1460], ['MIRROR LAKE', 1020, 1980], ['EMERALD MEADOW', 1420, 1760],
    ['SALTMERE SEA', 1500, 2345],
  ];
  for (const [name, rx, ry] of regions) {
    const [px, py] = toMap(rx, ry);
    g.fillText(name, px, py);
  }

  // Landmark pins with names; undiscovered places keep their mystery.
  for (const lm of LANDMARKS) {
    const [px, py] = toMap(lm.x, lm.y);
    const found = state.discovered.includes(lm.id);
    g.fillStyle = found ? '#c93b3b' : '#8a7a5a';
    g.strokeStyle = '#fff7e6';
    g.lineWidth = 2.2;
    g.beginPath(); g.arc(px, py, 8, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#fff7e6';
    g.beginPath(); g.arc(px, py, 3, 0, Math.PI * 2); g.fill();
    const [lx, ly] = MAP_LABEL_OFFSET[lm.id] ?? [0, -20];
    g.font = `800 15.5px ${FONT_UI}`;
    const label = found ? lm.name : '? ? ?';
    const tw = g.measureText(label).width;
    g.fillStyle = 'rgba(244,230,196,0.88)';
    g.beginPath();
    g.roundRect(px + lx - tw / 2 - 6, py + ly - 14, tw + 12, 21, 8);
    g.fill();
    g.fillStyle = '#4a380f';
    g.fillText(label, px + lx, py + ly + 1.5);
  }
  // Objective star and the player arrow.
  const objective = objectiveFor(state);
  if (objective) {
    const [px, py] = toMap(objective.x, objective.y);
    const pulse = 13 + Math.sin(state.t * 5) * 2.5;
    g.fillStyle = '#ffd34d';
    g.strokeStyle = '#8a6a1a';
    g.lineWidth = 2.4;
    g.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const rr = i % 2 ? pulse * 0.45 : pulse;
      const vx = px + Math.cos(a) * rr;
      const vy = py + Math.sin(a) * rr;
      if (i === 0) g.moveTo(vx, vy); else g.lineTo(vx, vy);
    }
    g.closePath(); g.fill(); g.stroke();
  }
  const [ppx, ppy] = toMap(state.player.x, state.player.y);
  g.fillStyle = '#1f5a68';
  g.strokeStyle = '#ffffff';
  g.lineWidth = 2.6;
  g.beginPath(); g.arc(ppx, ppy, 9, 0, Math.PI * 2); g.fill(); g.stroke();
  g.fillStyle = '#ffffff';
  g.font = `900 11px ${FONT_UI}`;
  g.fillText('YOU', ppx, ppy - 15);

  // Compass rose, top-right of the parchment.
  const compX = mx + mw - 66;
  const compY = my + 66;
  g.strokeStyle = '#8a6a34';
  g.lineWidth = 2;
  g.beginPath(); g.arc(compX, compY, 30, 0, Math.PI * 2); g.stroke();
  g.fillStyle = '#b03a2e';
  g.beginPath();
  g.moveTo(compX, compY - 30); g.lineTo(compX + 7, compY); g.lineTo(compX - 7, compY);
  g.closePath(); g.fill();
  g.fillStyle = '#7a5c22';
  g.beginPath();
  g.moveTo(compX, compY + 30); g.lineTo(compX + 7, compY); g.lineTo(compX - 7, compY);
  g.closePath(); g.fill();
  g.font = `900 17px ${FONT_DISPLAY}`;
  g.fillStyle = '#5d430a';
  g.fillText('N', compX, compY - 38);

  // Legend strip along the bottom.
  const legendY = my + mh - 62;
  g.textAlign = 'left';
  const legend = [
    ['#c93b3b', 'place found'],
    ['#8a7a5a', 'not yet found'],
    ['#ffd34d', 'your errand'],
    ['#1f5a68', 'you'],
  ];
  let lx = mx + 52;
  g.font = `700 14.5px ${FONT_UI}`;
  for (const [color, label] of legend) {
    g.fillStyle = color;
    g.strokeStyle = '#fff7e6';
    g.lineWidth = 2;
    g.beginPath(); g.arc(lx + 8, legendY + 6, 7.5, 0, Math.PI * 2); g.fill(); g.stroke();
    g.fillStyle = '#4a380f';
    g.fillText(label, lx + 23, legendY + 11);
    lx += 42 + g.measureText(label).width + 34;
  }
  g.strokeStyle = '#b03a2e';
  g.lineWidth = 4;
  g.setLineDash([1, 9]);
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(lx, legendY + 6); g.lineTo(lx + 44, legendY + 6); g.stroke();
  g.setLineDash([]);
  g.fillStyle = '#4a380f';
  g.fillText('road route', lx + 54, legendY + 11);

  g.textAlign = 'center';
  g.font = `700 15px ${FONT_UI}`;
  g.fillStyle = '#7a5c22';
  g.fillText(
    `${state.discovered.length} of ${LANDMARKS.length} places discovered · press M to fold the map away`,
    view.w / 2, my + mh - 24,
  );
}

// ---- title and help ------------------------------------------------------------------------

export function drawTitle(g, state, view) {
  const { w, h } = view;
  const top = g.createLinearGradient(0, 0, 0, h * 0.52);
  top.addColorStop(0, 'rgba(24,20,34,0.62)');
  top.addColorStop(1, 'rgba(24,20,34,0)');
  g.fillStyle = top;
  g.fillRect(0, 0, w, h * 0.52);
  const bottom = g.createLinearGradient(0, h * 0.58, 0, h);
  bottom.addColorStop(0, 'rgba(24,20,34,0)');
  bottom.addColorStop(1, 'rgba(24,20,34,0.72)');
  g.fillStyle = bottom;
  g.fillRect(0, h * 0.58, w, h * 0.42);

  g.textAlign = 'center';
  g.fillStyle = '#ffcf7a';
  g.font = `800 17px ${FONT_UI}`;
  g.fillText('A  S M A L L  V A L E  W I T H  E V E R Y  R O A D  I N  I T', w / 2, 86);
  g.font = `900 92px ${FONT_DISPLAY}`;
  g.fillStyle = 'rgba(40,26,10,0.55)';
  g.fillText('Saltmere Vale', w / 2 + 4, 176 + 4);
  const titleGrad = g.createLinearGradient(0, 100, 0, 182);
  titleGrad.addColorStop(0, '#fff7e6');
  titleGrad.addColorStop(1, '#ffd98a');
  g.fillStyle = titleGrad;
  g.fillText('Saltmere Vale', w / 2, 176);
  g.font = `italic 600 21px ${FONT_DISPLAY}`;
  g.fillStyle = '#f3e9d2';
  g.fillText('Deliver the parcel. Light the beacons. Find the cat. Race the loop.', w / 2, 216);

  const pulse = 1 + Math.sin(state.t * 3.2) * 0.035;
  g.save();
  g.translate(w / 2, h - 148);
  g.scale(pulse, pulse);
  panel(g, -218, -30, 436, 60, 'rgba(160,52,44,0.92)', 'rgba(255,220,170,0.85)');
  g.fillStyle = '#fff7e6';
  g.font = `900 24px ${FONT_UI}`;
  g.fillText('Press Enter or click to explore', 0, 8.5);
  g.restore();

  const chips = ['WASD · move', 'Shift · sprint', 'Space · talk', 'E · cart and boat', 'M · map', 'H · help'];
  g.font = `700 14.5px ${FONT_UI}`;
  const widths = chips.map((c) => g.measureText(c).width + 30);
  const total = widths.reduce((a, b) => a + b, 0) + (chips.length - 1) * 10;
  let cx = w / 2 - total / 2;
  chips.forEach((chip, i) => {
    panel(g, cx, h - 76, widths[i], 34, 'rgba(24,22,18,0.72)', 'rgba(255,220,150,0.4)');
    g.fillStyle = '#f3e9d2';
    g.fillText(chip, cx + widths[i] / 2, h - 54);
    cx += widths[i] + 10;
  });
}

export function drawHelp(g, state, view) {
  g.fillStyle = 'rgba(16,20,26,0.66)';
  g.fillRect(0, 0, view.w, view.h);
  const w = Math.min(820, view.w - 60);
  const h = Math.min(600, view.h - 50);
  const x = view.w / 2 - w / 2;
  const y = view.h / 2 - h / 2;
  panel(g, x, y, w, h, 'rgba(34,28,18,0.96)', 'rgba(255,211,77,0.6)');
  g.textAlign = 'center';
  g.fillStyle = '#ffd34d';
  g.font = `900 34px ${FONT_DISPLAY}`;
  g.fillText('How to wander Saltmere Vale', view.w / 2, y + 54);

  const left = x + 44;
  const colW = (w - 110) / 2;
  g.textAlign = 'left';
  g.fillStyle = '#ffcf7a';
  g.font = `800 16px ${FONT_UI}`;
  g.fillText('CONTROLS', left, y + 96);
  const controls = [
    ['WASD / arrows', 'walk, or drive'],
    ['Shift', 'sprint (watch stamina)'],
    ['Space', 'talk, light beacons, read signs'],
    ['E', 'borrow the cart or the skiff'],
    ['M / Tab', 'parchment map'],
    ['Mouse wheel', 'camera zoom'],
    ['P', 'pause'],
    ['U', 'sound on or off'],
    ['R', 'start a new morning'],
    ['H', 'this page'],
  ];
  g.font = `600 15px ${FONT_UI}`;
  controls.forEach(([key, what], i) => {
    const cy = y + 126 + i * 30;
    g.fillStyle = '#fff7e6';
    g.font = `800 15px ${FONT_UI}`;
    g.fillText(key, left, cy);
    g.fillStyle = '#e8dcc0';
    g.font = `600 15px ${FONT_UI}`;
    g.fillText(what, left + 128, cy);
  });

  const right = left + colW + 26;
  g.fillStyle = '#ffcf7a';
  g.font = `800 16px ${FONT_UI}`;
  g.fillText('THE ERRANDS', right, y + 96);
  const errands = [
    '1. A parcel for the lighthouse',
    '2. Light the three beacons',
    '3. Gather eight star shards',
    '4. Find Biscuit the cat',
    '5. Race the full road loop',
    '6. A trout for the astronomer',
  ];
  g.font = `600 15.5px ${FONT_UI}`;
  errands.forEach((line, i) => {
    g.fillStyle = i < state.quest.idx ? '#9fc98a' : i === state.quest.idx ? '#fff7e6' : '#cbb98f';
    g.fillText(`${i < state.quest.idx ? '✓ ' : ''}${line}`, right, y + 126 + i * 30);
  });
  g.fillStyle = '#ffcf7a';
  g.font = `800 16px ${FONT_UI}`;
  g.fillText('ROAD WISDOM', right, y + 126 + errands.length * 30 + 16);
  g.fillStyle = '#e8dcc0';
  g.font = `600 15px ${FONT_UI}`;
  const wisdom = [
    'Roads are fast. Grass, sand and',
    'forest slow you; swimming is slowest.',
    'The cart flies on roads and bogs',
    'down off them. Wolves hunt Pinewood',
    'at night, but lantern light holds',
    'them back. The Sun Shrine heals.',
  ];
  wisdom.forEach((line, i) => g.fillText(line, right, y + 156 + errands.length * 30 + i * 24));

  g.textAlign = 'center';
  g.fillStyle = '#d8c9a8';
  g.font = `700 15px ${FONT_UI}`;
  g.fillText('Progress saves in this browser. Press H to keep exploring.', view.w / 2, y + h - 26);
}
