// Saltmere Vale: painting the world. Terrain is blitted from the pre-painted
// canvas in world.js; everything that stands up (trees, houses, landmarks,
// people, the cart) is drawn as chunky shaded shapes sorted by their feet, so
// the player walks behind roofs and in front of trunks the way a top-down world
// should feel. A tint pass carries dawn, sunset and night, then a glow pass
// puts the lantern, windows, beacons and lighthouse beam back on top.

import { WORLD, LANDMARKS, BEACONS, SHARD_SPOTS, RACE_GATES, clamp, lerp, dist, FONT_UI } from './config.js';
import { objectiveFor } from './quests.js';

// Daylight keyframes across timeOfDay: 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight.
const DAY_STOPS = [
  [0.0, 255, 176, 102, 0.16],
  [0.1, 255, 214, 150, 0.05],
  [0.25, 255, 255, 255, 0.0],
  [0.42, 255, 196, 120, 0.1],
  [0.5, 255, 122, 60, 0.44],
  [0.57, 122, 84, 150, 0.4],
  [0.66, 18, 28, 74, 0.54],
  [0.82, 12, 20, 58, 0.58],
  [0.93, 70, 70, 120, 0.36],
  [1.0, 255, 176, 102, 0.16],
];

export function dayTint(timeOfDay) {
  for (let i = 0; i + 1 < DAY_STOPS.length; i++) {
    const [t0, r0, g0, b0, a0] = DAY_STOPS[i];
    const [t1, r1, g1, b1, a1] = DAY_STOPS[i + 1];
    if (timeOfDay >= t0 && timeOfDay <= t1) {
      const k = (timeOfDay - t0) / (t1 - t0 || 1);
      return {
        r: Math.round(lerp(r0, r1, k)), g: Math.round(lerp(g0, g1, k)),
        b: Math.round(lerp(b0, b1, k)), a: lerp(a0, a1, k),
      };
    }
  }
  return { r: 255, g: 255, b: 255, a: 0 };
}

export function nightFactor(timeOfDay) {
  if (timeOfDay < 0.52 || timeOfDay > 0.97) return 0;
  if (timeOfDay < 0.64) return (timeOfDay - 0.52) / 0.12;
  if (timeOfDay > 0.9) return (0.97 - timeOfDay) / 0.07;
  return 1;
}

function shadowEllipse(g, x, y, rx, ry, sun) {
  g.save();
  g.fillStyle = 'rgba(38,52,30,0.28)';
  g.beginPath();
  g.ellipse(x + sun.dx, y + sun.dy, rx, ry, 0, 0, Math.PI * 2);
  g.fill();
  g.restore();
}

// Sun direction for shadows: long at dawn and dusk, short at noon, gone at night.
function sunShadow(timeOfDay) {
  const dayK = clamp(1 - Math.abs(timeOfDay - 0.25) / 0.27, 0, 1);
  const side = timeOfDay < 0.25 ? -1 : 1;
  return { dx: side * (1 - dayK) * 46 + 8, dy: 10 + (1 - dayK) * 10, alpha: dayK };
}

// ---- small standing things -----------------------------------------------------

function drawPine(g, tree, sun, snowy) {
  const s = tree.s;
  shadowEllipse(g, tree.x, tree.y, 30 * s, 10 * s, sun);
  g.fillStyle = '#6e4a2c';
  g.fillRect(tree.x - 4 * s, tree.y - 22 * s, 8 * s, 24 * s);
  const layers = [
    [46, 30, '#2e6b3e'], [38, 62, '#35784a'], [28, 92, '#3f8a54'],
  ];
  for (const [halfW, lift, color] of layers) {
    g.fillStyle = color;
    g.beginPath();
    g.moveTo(tree.x - halfW * s, tree.y - lift * s + 34 * s);
    g.lineTo(tree.x + tree.lean * 60 * s, tree.y - lift * s - 26 * s);
    g.lineTo(tree.x + halfW * s, tree.y - lift * s + 34 * s);
    g.closePath();
    g.fill();
    if (snowy) {
      g.fillStyle = 'rgba(255,255,255,0.85)';
      g.beginPath();
      g.moveTo(tree.x - halfW * 0.45 * s, tree.y - lift * s + 2 * s);
      g.lineTo(tree.x + tree.lean * 60 * s, tree.y - lift * s - 26 * s);
      g.lineTo(tree.x + halfW * 0.45 * s, tree.y - lift * s + 2 * s);
      g.closePath();
      g.fill();
    }
  }
}

function drawOak(g, tree, sun) {
  const s = tree.s;
  shadowEllipse(g, tree.x, tree.y, 38 * s, 12 * s, sun);
  g.strokeStyle = '#6e4a2c';
  g.lineWidth = 9 * s;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(tree.x, tree.y);
  g.quadraticCurveTo(tree.x + tree.lean * 90 * s, tree.y - 34 * s, tree.x + tree.lean * 130 * s, tree.y - 56 * s);
  g.stroke();
  const greens = ['#4d8a3d', '#5da047', '#6fb254'];
  const blobs = [[0, -78, 44], [-34, -58, 32], [34, -60, 34], [4, -102, 34]];
  blobs.forEach(([ox, oy, r], i) => {
    g.fillStyle = greens[(i + Math.floor(tree.tone * 3)) % 3];
    g.beginPath();
    g.arc(tree.x + ox * s, tree.y + oy * s, r * s, 0, Math.PI * 2);
    g.fill();
  });
  g.fillStyle = 'rgba(255,240,180,0.35)';
  g.beginPath();
  g.arc(tree.x - 14 * s, tree.y - 92 * s, 20 * s, 0, Math.PI * 2);
  g.fill();
  // A few apples on some oaks, because orchards near villages just happen.
  if (tree.tone > 0.55) {
    g.fillStyle = '#d64541';
    for (let i = 0; i < 6; i++) {
      const a = i * 1.7 + tree.tone * 9;
      g.beginPath();
      g.arc(tree.x + Math.cos(a) * 36 * s, tree.y - 72 * s + Math.sin(a) * 26 * s, 4.2 * s, 0, Math.PI * 2);
      g.fill();
    }
  }
}

function drawHouse(g, house, sun, lit) {
  const { x, y, w, h } = house;
  shadowEllipse(g, x, y + 6, w * 0.62, 18, sun);
  // Walls with a warm gradient and a stone foot.
  const wallGrad = g.createLinearGradient(x, y - h, x, y);
  wallGrad.addColorStop(0, house.wall);
  wallGrad.addColorStop(1, '#dcc39a');
  g.fillStyle = wallGrad;
  g.beginPath();
  g.roundRect(x - w / 2, y - h, w, h, 6);
  g.fill();
  g.fillStyle = 'rgba(120,100,80,0.5)';
  g.fillRect(x - w / 2, y - 10, w, 10);
  // Timber corners.
  g.fillStyle = '#7a5a3a';
  g.fillRect(x - w / 2, y - h, 7, h);
  g.fillRect(x + w / 2 - 7, y - h, 7, h);
  // Roof: two slopes meeting at a ridge, overhanging the walls.
  const roofH = h * 0.72;
  g.fillStyle = house.roof;
  g.beginPath();
  g.moveTo(x - w / 2 - 14, y - h + 6);
  g.lineTo(x, y - h - roofH);
  g.lineTo(x + w / 2 + 14, y - h + 6);
  g.closePath();
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.16)';
  g.beginPath();
  g.moveTo(x - w / 2 - 14, y - h + 6);
  g.lineTo(x, y - h - roofH);
  g.lineTo(x, y - h + 6);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(90,40,26,0.45)';
  g.lineWidth = 3;
  for (let i = 1; i <= 3; i++) {
    const t = i / 4;
    g.beginPath();
    g.moveTo(lerp(x - w / 2 - 14, x, t), lerp(y - h + 6, y - h - roofH, t));
    g.lineTo(lerp(x + w / 2 + 14, x, t), lerp(y - h + 6, y - h - roofH, t));
    g.stroke();
  }
  if (house.chimney) {
    g.fillStyle = '#9a8a7a';
    g.fillRect(x + w * 0.22, y - h - roofH * 0.72, 16, 34);
    g.fillStyle = '#7d6f60';
    g.fillRect(x + w * 0.22 - 3, y - h - roofH * 0.72 - 6, 22, 8);
  }
  // Door and windows; windows glow once the light goes.
  g.fillStyle = '#6e4a2c';
  g.beginPath();
  g.roundRect(x - 13, y - 46, 26, 46, [12, 12, 0, 0]);
  g.fill();
  g.fillStyle = '#ffd34d';
  g.beginPath(); g.arc(x + 7, y - 22, 3, 0, Math.PI * 2); g.fill();
  for (const wx of [x - w / 2 + 16, x + w / 2 - 34]) {
    g.fillStyle = lit > 0.25 ? '#ffca6a' : '#bfe0ea';
    g.beginPath();
    g.roundRect(wx, y - h + 20, 18, 22, 4);
    g.fill();
    g.strokeStyle = '#7a5a3a';
    g.lineWidth = 3;
    g.stroke();
    g.beginPath();
    g.moveTo(wx + 9, y - h + 20); g.lineTo(wx + 9, y - h + 42);
    g.stroke();
  }
  // Flower box under one window.
  g.fillStyle = '#8a5a3a';
  g.fillRect(x - w / 2 + 12, y - h + 44, 26, 8);
  g.fillStyle = '#e56b8a';
  for (let i = 0; i < 4; i++) {
    g.beginPath(); g.arc(x - w / 2 + 17 + i * 7, y - h + 43, 3.6, 0, Math.PI * 2); g.fill();
  }
}

function drawStall(g, stall, sun) {
  const { x, y } = stall;
  shadowEllipse(g, x, y + 4, 58, 14, sun);
  g.fillStyle = '#8a6a45';
  g.fillRect(x - 46, y - 34, 92, 36);
  g.fillStyle = '#a37c50';
  g.fillRect(x - 46, y - 34, 92, 9);
  // Goods: fish silver, bread gold, apples red, in little rows.
  const goods = ['#cfe3ea', '#e8b45a', '#d64541', '#7fae4c'];
  for (let i = 0; i < 8; i++) {
    g.fillStyle = goods[i % 4];
    g.beginPath();
    g.ellipse(x - 36 + i * 10.5, y - 38, 5, 3.6, 0.4, 0, Math.PI * 2);
    g.fill();
  }
  g.strokeStyle = '#6e5436';
  g.lineWidth = 5;
  for (const px of [x - 48, x + 48]) {
    g.beginPath(); g.moveTo(px, y); g.lineTo(px, y - 78); g.stroke();
  }
  // Striped awning.
  for (let i = 0; i < 6; i++) {
    g.fillStyle = i % 2 ? '#f7ecd4' : stall.awning;
    g.beginPath();
    const x0 = x - 58 + i * 19.3;
    g.moveTo(x0, y - 66);
    g.lineTo(x0 + 9, y - 92);
    g.lineTo(x0 + 28, y - 92);
    g.lineTo(x0 + 19.3, y - 66);
    g.closePath();
    g.fill();
  }
}

// ---- people ---------------------------------------------------------------------

export function drawTraveler(g, x, y, opts) {
  const { face = 1, walkPhase = 0, moving = false, lantern = false, t = 0, swimming = false } = opts;
  const bob = moving ? Math.abs(Math.sin(walkPhase)) * 4 : Math.sin(t * 2) * 1.2;
  const legSwing = moving ? Math.sin(walkPhase) * 13 : 0;
  g.save();
  g.translate(x, y);
  g.scale(face, 1);
  // Soft shadow and a pale ring so the hero reads at any zoom.
  g.fillStyle = 'rgba(30,44,26,0.32)';
  g.beginPath(); g.ellipse(0, 4, 22, 7, 0, 0, Math.PI * 2); g.fill();
  if (opts.heroRing) {
    g.strokeStyle = 'rgba(255,246,214,0.85)';
    g.lineWidth = 3;
    g.beginPath(); g.ellipse(0, 4, 27, 10, 0, 0, Math.PI * 2); g.stroke();
  }
  if (swimming) {
    g.strokeStyle = 'rgba(255,255,255,0.7)';
    g.lineWidth = 3;
    for (let i = 0; i < 2; i++) {
      g.beginPath();
      g.ellipse(0, 2, 26 + i * 13 + Math.sin(t * 3 + i) * 3, 9 + i * 4, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
  const baseY = swimming ? -14 : 0;
  // Legs and boots.
  if (!swimming) {
    g.strokeStyle = '#4a3a2e';
    g.lineWidth = 8;
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(-4, -22 - bob); g.lineTo(-4 + legSwing, -2); g.stroke();
    g.beginPath(); g.moveTo(5, -22 - bob); g.lineTo(5 - legSwing, -2); g.stroke();
    g.fillStyle = '#5d4030';
    g.beginPath(); g.ellipse(-2 + legSwing, -1, 7, 4, 0, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.ellipse(7 - legSwing, -1, 7, 4, 0, 0, Math.PI * 2); g.fill();
  }
  // Cloak body, teal with a darker hem.
  const cloak = g.createLinearGradient(0, -58, 0, -14);
  cloak.addColorStop(0, '#2e7d8c');
  cloak.addColorStop(1, '#1f5a68');
  g.fillStyle = cloak;
  g.beginPath();
  g.moveTo(-15, baseY - 16 - bob);
  g.quadraticCurveTo(-19, baseY - 46 - bob, -9, baseY - 56 - bob);
  g.lineTo(11, baseY - 56 - bob);
  g.quadraticCurveTo(19, baseY - 44 - bob, 15, baseY - 16 - bob);
  g.quadraticCurveTo(0, baseY - 10 - bob, -15, baseY - 16 - bob);
  g.fill();
  // Satchel and belt.
  g.fillStyle = '#8a5a3a';
  g.beginPath(); g.roundRect(-16, baseY - 34 - bob, 13, 15, 3); g.fill();
  g.fillStyle = '#5d4030';
  g.fillRect(-13, baseY - 30 - bob, 27, 5);
  g.fillStyle = '#ffd34d';
  g.fillRect(0, baseY - 30 - bob, 6, 5);
  // Arm, swinging; the front hand carries the lantern after dark.
  const armSwing = moving ? Math.sin(walkPhase) * 8 : Math.sin(t * 2) * 2;
  g.strokeStyle = '#256b7a';
  g.lineWidth = 8;
  g.beginPath();
  g.moveTo(10, baseY - 50 - bob);
  g.lineTo(17 + armSwing * 0.5, baseY - 30 - bob);
  g.stroke();
  g.fillStyle = '#f2c49b';
  g.beginPath(); g.arc(17 + armSwing * 0.5, baseY - 29 - bob, 4.6, 0, Math.PI * 2); g.fill();
  if (lantern) {
    const lx = 20 + armSwing * 0.5;
    const ly = baseY - 22 - bob + Math.sin(t * 3.1) * 1.6;
    g.strokeStyle = '#3a3a42';
    g.lineWidth = 2.5;
    g.beginPath(); g.moveTo(17 + armSwing * 0.5, baseY - 29 - bob); g.lineTo(lx, ly - 8); g.stroke();
    g.fillStyle = '#3a3a42';
    g.beginPath(); g.roundRect(lx - 6, ly - 8, 12, 16, 3); g.fill();
    g.fillStyle = '#ffd98a';
    g.beginPath(); g.roundRect(lx - 3.6, ly - 5, 7.2, 10, 2); g.fill();
  }
  // Head, hood, and the red scarf that flutters behind.
  const scarfWave = Math.sin(t * 6 + walkPhase) * (moving ? 6 : 2.5);
  g.fillStyle = '#c93b3b';
  g.beginPath();
  g.moveTo(-6, baseY - 56 - bob);
  g.quadraticCurveTo(-26, baseY - 52 - bob + scarfWave, -34 - (moving ? 10 : 0), baseY - 42 - bob + scarfWave * 1.6);
  g.quadraticCurveTo(-22, baseY - 40 - bob + scarfWave, -6, baseY - 46 - bob);
  g.closePath();
  g.fill();
  g.fillStyle = '#f2c49b';
  g.beginPath(); g.arc(2, baseY - 64 - bob, 11, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#256b7a';
  g.beginPath();
  g.arc(0, baseY - 66 - bob, 13.5, Math.PI * 0.95, Math.PI * 2.05);
  g.quadraticCurveTo(14, baseY - 52 - bob, 8, baseY - 50 - bob);
  g.lineTo(-9, baseY - 50 - bob);
  g.quadraticCurveTo(-15, baseY - 54 - bob, -13, baseY - 66 - bob);
  g.fill();
  g.fillStyle = '#c93b3b';
  g.beginPath(); g.roundRect(-8, baseY - 57 - bob, 19, 7, 3.5); g.fill();
  g.fillStyle = '#2e2118';
  g.beginPath(); g.arc(7, baseY - 64 - bob, 1.9, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(120,70,40,0.8)';
  g.lineWidth = 1.8;
  g.beginPath(); g.arc(6, baseY - 59 - bob, 3.4, 0.15 * Math.PI, 0.75 * Math.PI); g.stroke();
  g.restore();
}

function drawNpc(g, npc, t) {
  const bob = npc.moving ? Math.abs(Math.sin(npc.walkPhase)) * 3.4 : Math.sin(t * 1.8 + npc.home[0]) * 1;
  const legSwing = npc.moving ? Math.sin(npc.walkPhase) * 10 : 0;
  g.save();
  g.translate(npc.x, npc.y);
  g.scale(npc.face, 1);
  g.fillStyle = 'rgba(30,44,26,0.3)';
  g.beginPath(); g.ellipse(0, 3, 18, 6, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#4a3a2e';
  g.lineWidth = 7;
  g.lineCap = 'round';
  g.beginPath(); g.moveTo(-3, -20 - bob); g.lineTo(-3 + legSwing, -2); g.stroke();
  g.beginPath(); g.moveTo(4, -20 - bob); g.lineTo(4 - legSwing, -2); g.stroke();
  const body = g.createLinearGradient(0, -52, 0, -14);
  body.addColorStop(0, npc.coat);
  body.addColorStop(1, shade(npc.coat, -34));
  g.fillStyle = body;
  g.beginPath();
  g.moveTo(-13, -14 - bob);
  g.quadraticCurveTo(-16, -42 - bob, -8, -50 - bob);
  g.lineTo(10, -50 - bob);
  g.quadraticCurveTo(16, -40 - bob, 13, -14 - bob);
  g.quadraticCurveTo(0, -9 - bob, -13, -14 - bob);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath(); g.roundRect(-6, -50 - bob, 13, 6, 3); g.fill();
  g.strokeStyle = shade(npc.coat, -18);
  g.lineWidth = 7;
  const armSwing = npc.moving ? Math.sin(npc.walkPhase) * 7 : 0;
  g.beginPath(); g.moveTo(9, -45 - bob); g.lineTo(15 + armSwing * 0.5, -27 - bob); g.stroke();
  g.fillStyle = npc.skin;
  g.beginPath(); g.arc(15 + armSwing * 0.5, -26 - bob, 4.2, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.arc(1, -59 - bob, 10.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = npc.hair;
  g.beginPath(); g.arc(-1, -62 - bob, 11, Math.PI * 0.9, Math.PI * 2.02); g.fill();
  g.beginPath(); g.roundRect(-12, -64 - bob, 6, 18, 3); g.fill();
  g.fillStyle = '#2e2118';
  g.beginPath(); g.arc(6, -59 - bob, 1.8, 0, Math.PI * 2); g.fill();
  g.restore();
}

// Darken or lighten a hex colour by an amount, for coat shading.
function shade(hex, amount) {
  const n = Number.parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amount, 0, 255);
  const gg = clamp(((n >> 8) & 255) + amount, 0, 255);
  const b = clamp((n & 255) + amount, 0, 255);
  return `rgb(${r},${gg},${b})`;
}

// ---- animals and vehicles --------------------------------------------------------

function drawSheep(g, sheep, t) {
  g.save();
  g.translate(sheep.x, sheep.y);
  g.scale(sheep.face, 1);
  g.fillStyle = 'rgba(30,44,26,0.26)';
  g.beginPath(); g.ellipse(0, 3, 24, 7, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#5a4a3e';
  g.lineWidth = 4.5;
  const step = sheep.moving ? Math.sin(t * 9 + sheep.x) * 5 : 0;
  for (const [lx, ph] of [[-13, 0], [12, 1]]) {
    g.beginPath(); g.moveTo(lx, -12); g.lineTo(lx + (ph ? step : -step), 0); g.stroke();
  }
  g.fillStyle = '#f6f1e4';
  for (const [ox, oy, r] of [[0, -24, 19], [-15, -20, 13], [15, -20, 13], [-6, -33, 13], [8, -33, 12]]) {
    g.beginPath(); g.arc(ox, oy, r, 0, Math.PI * 2); g.fill();
  }
  const grazeDip = sheep.moving ? 0 : Math.max(0, Math.sin(sheep.graze * 0.8)) * 9;
  g.fillStyle = '#4a3a32';
  g.beginPath(); g.ellipse(24, -26 + grazeDip, 8, 6.5, 0.5, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath(); g.arc(27, -28 + grazeDip, 1.7, 0, Math.PI * 2); g.fill();
  g.restore();
}

function drawWolf(g, wolf, t) {
  g.save();
  g.translate(wolf.x, wolf.y);
  g.scale(wolf.face, 1);
  g.fillStyle = 'rgba(10,14,26,0.4)';
  g.beginPath(); g.ellipse(0, 3, 30, 8, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#3d4450';
  g.lineWidth = 5.5;
  g.lineCap = 'round';
  const run = Math.sin(wolf.walkPhase) * 9;
  for (const [lx, ph] of [[-16, 0], [-9, 1], [13, 1], [19, 0]]) {
    g.beginPath(); g.moveTo(lx, -16); g.lineTo(lx + (ph ? run : -run), 0); g.stroke();
  }
  g.strokeStyle = '#4a5260';
  g.lineWidth = 7;
  g.beginPath();
  g.moveTo(-24, -30);
  g.quadraticCurveTo(-40, -38 + Math.sin(t * 5 + wolf.x) * 3, -46, -24);
  g.stroke();
  const body = g.createLinearGradient(0, -44, 0, -16);
  body.addColorStop(0, '#5a6472');
  body.addColorStop(1, '#39414d');
  g.fillStyle = body;
  g.beginPath(); g.ellipse(0, -30, 30, 15, 0, 0, Math.PI * 2); g.fill();
  g.beginPath(); g.ellipse(30, -38, 13, 10, -0.25, 0, Math.PI * 2); g.fill();
  g.beginPath();
  g.moveTo(40, -36); g.lineTo(54, -30); g.lineTo(40, -27); g.closePath(); g.fill();
  g.fillStyle = '#39414d';
  for (const ex of [22, 32]) {
    g.beginPath();
    g.moveTo(ex, -46); g.lineTo(ex + 3, -58); g.lineTo(ex + 8, -45); g.closePath(); g.fill();
  }
  g.fillStyle = '#ffcf4d';
  g.beginPath(); g.arc(34, -40, 2.4, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.moveTo(46, -29); g.lineTo(49, -23); g.lineTo(52, -29); g.closePath(); g.fill();
  g.restore();
}

function drawCat(g, cat, t, following) {
  g.save();
  g.translate(cat.x, cat.y);
  g.fillStyle = 'rgba(30,44,26,0.28)';
  g.beginPath(); g.ellipse(0, 2, 15, 5, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#d9822e';
  g.lineWidth = 4.5;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(-13, -12);
  g.quadraticCurveTo(-24, -26 + Math.sin(t * 4) * 3, -19, -34);
  g.stroke();
  g.fillStyle = '#e8933c';
  g.beginPath(); g.ellipse(0, -13, 17, 10, 0, 0, Math.PI * 2); g.fill();
  g.strokeStyle = '#c96f2e';
  g.lineWidth = 3;
  for (const sx of [-8, -1, 6]) {
    g.beginPath(); g.moveTo(sx, -21); g.lineTo(sx, -13); g.stroke();
  }
  g.fillStyle = '#e8933c';
  g.beginPath(); g.arc(16, -20, 9, 0, Math.PI * 2); g.fill();
  for (const ex of [10, 19]) {
    g.beginPath();
    g.moveTo(ex, -27); g.lineTo(ex + 2, -36); g.lineTo(ex + 7, -26); g.closePath(); g.fill();
  }
  g.fillStyle = '#2e2118';
  g.beginPath(); g.arc(19, -20, 1.7, 0, Math.PI * 2); g.fill();
  if (!following) {
    g.fillStyle = 'rgba(255,255,255,0.9)';
    g.font = `700 15px ${FONT_UI}`;
    g.textAlign = 'center';
    g.fillText('?', 16, -44 + Math.sin(t * 3) * 3);
  }
  g.restore();
}

function drawCart(g, cart, state, driving) {
  g.save();
  g.translate(cart.x, cart.y);
  g.rotate(cart.angle);
  g.fillStyle = 'rgba(30,44,26,0.34)';
  g.beginPath(); g.ellipse(2, 14, 52, 16, 0, 0, Math.PI * 2); g.fill();
  const wheelSpin = state.t * cart.speed * 0.045;
  for (const [wx, wy] of [[-30, 20], [32, 20], [-30, -20], [32, -20]]) {
    g.save();
    g.translate(wx, wy);
    g.fillStyle = '#2e2a26';
    g.beginPath(); g.arc(0, 0, 13, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#c9c9c9';
    g.lineWidth = 3;
    for (let i = 0; i < 3; i++) {
      const a = wheelSpin + (i * Math.PI) / 3;
      g.beginPath();
      g.moveTo(Math.cos(a) * -9, Math.sin(a) * -9);
      g.lineTo(Math.cos(a) * 9, Math.sin(a) * 9);
      g.stroke();
    }
    g.fillStyle = '#ffd34d';
    g.beginPath(); g.arc(0, 0, 3.6, 0, Math.PI * 2); g.fill();
    g.restore();
  }
  // Red body with a cream stripe, open seat, little windscreen and lamps.
  const body = g.createLinearGradient(0, -24, 0, 24);
  body.addColorStop(0, '#e0524a');
  body.addColorStop(0.55, '#c93b3b');
  body.addColorStop(1, '#9c2b2b');
  g.fillStyle = body;
  g.beginPath();
  g.roundRect(-48, -23, 100, 46, 16);
  g.fill();
  g.fillStyle = '#f7ecd4';
  g.fillRect(-48, 8, 100, 7);
  g.fillStyle = '#7a4a3a';
  g.beginPath(); g.roundRect(-30, -17, 42, 34, 9); g.fill();
  g.fillStyle = '#5d3a2a';
  g.beginPath(); g.roundRect(-30, -17, 14, 34, 7); g.fill();
  g.fillStyle = 'rgba(190,228,240,0.75)';
  g.beginPath();
  g.moveTo(16, -19); g.lineTo(30, -13); g.lineTo(30, 13); g.lineTo(16, 19);
  g.closePath(); g.fill();
  g.strokeStyle = '#3a3a42';
  g.lineWidth = 3.4;
  g.beginPath(); g.arc(10, 0, 9, 0, Math.PI * 2); g.stroke();
  for (const ly of [-15, 15]) {
    g.fillStyle = '#ffe9a8';
    g.beginPath(); g.arc(52, ly, 6, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#8a6a2a';
    g.lineWidth = 2.4;
    g.stroke();
  }
  g.fillStyle = '#f7ecd4';
  g.font = `800 13px ${FONT_UI}`;
  g.textAlign = 'center';
  g.fillText('VALE-1', -38, 4);
  g.restore();
  if (driving) {
    // The traveler at the wheel, drawn upright over the seat.
    drawTraveler(g, cart.x - Math.cos(cart.angle) * 8, cart.y - Math.sin(cart.angle) * 8 - 6, {
      face: Math.cos(cart.angle) >= 0 ? 1 : -1,
      moving: Math.abs(cart.speed) > 30,
      walkPhase: state.t * 2,
      t: state.t,
      lantern: false,
    });
  }
}

function drawBoat(g, boat, state, driving) {
  g.save();
  g.translate(boat.x, boat.y + Math.sin(state.t * 1.6 + boat.x * 0.01) * 3);
  g.rotate(boat.angle);
  g.fillStyle = 'rgba(20,60,84,0.35)';
  g.beginPath(); g.ellipse(0, 10, 54, 15, 0, 0, Math.PI * 2); g.fill();
  g.fillStyle = '#7a4a3a';
  g.beginPath();
  g.moveTo(-48, -16);
  g.quadraticCurveTo(30, -24, 58, 0);
  g.quadraticCurveTo(30, 24, -48, 16);
  g.quadraticCurveTo(-56, 0, -48, -16);
  g.fill();
  g.fillStyle = '#a37c50';
  g.beginPath();
  g.moveTo(-40, -11);
  g.quadraticCurveTo(26, -17, 48, 0);
  g.quadraticCurveTo(26, 17, -40, 11);
  g.quadraticCurveTo(-46, 0, -40, -11);
  g.fill();
  g.fillStyle = '#8a6a45';
  g.fillRect(-34, -13, 9, 26);
  g.fillRect(6, -14, 9, 28);
  g.strokeStyle = '#5d4030';
  g.lineWidth = 4.5;
  g.beginPath(); g.moveTo(-2, 0); g.lineTo(-2, -64); g.stroke();
  g.fillStyle = '#f7ecd4';
  g.beginPath();
  g.moveTo(1, -62);
  g.quadraticCurveTo(34, -34, 2, -8);
  g.closePath(); g.fill();
  g.fillStyle = '#c93b3b';
  g.beginPath();
  g.moveTo(-2, -64); g.lineTo(16, -58); g.lineTo(-2, -52); g.closePath(); g.fill();
  g.restore();
  if (driving) {
    drawTraveler(g, boat.x - 14, boat.y - 4, {
      face: Math.cos(boat.angle) >= 0 ? 1 : -1, t: state.t, lantern: nightFactor(state.timeOfDay) > 0.4,
    });
  }
}

// ---- landmarks ---------------------------------------------------------------------

function stoneWall(g, x, y, w, h, tone = '#9aa0a8') {
  g.fillStyle = tone;
  g.fillRect(x, y, w, h);
  g.strokeStyle = 'rgba(70,78,88,0.5)';
  g.lineWidth = 2;
  for (let row = 1; row < 4; row++) {
    g.beginPath(); g.moveTo(x, y + (h / 4) * row); g.lineTo(x + w, y + (h / 4) * row); g.stroke();
  }
  for (let i = 0; i < 5; i++) {
    const bx = x + ((i + (Math.floor(y) % 2) * 0.5) * w) / 5;
    g.beginPath(); g.moveTo(bx, y); g.lineTo(bx, y + h); g.stroke();
  }
}

function drawLandmark(g, lm, state, sun, lit) {
  const { x, y } = lm;
  const t = state.t;
  if (lm.id === 'windmill') {
    shadowEllipse(g, x, y + 8, 62, 16, sun);
    g.fillStyle = '#e8dcc0';
    g.beginPath();
    g.moveTo(x - 42, y); g.lineTo(x - 26, y - 150); g.lineTo(x + 26, y - 150); g.lineTo(x + 42, y);
    g.closePath(); g.fill();
    g.fillStyle = 'rgba(160,130,90,0.35)';
    g.beginPath();
    g.moveTo(x, y); g.lineTo(x, y - 150); g.lineTo(x + 26, y - 150); g.lineTo(x + 42, y);
    g.closePath(); g.fill();
    g.fillStyle = '#8c5a3a';
    g.beginPath();
    g.moveTo(x - 36, y - 148); g.lineTo(x, y - 196); g.lineTo(x + 36, y - 148);
    g.closePath(); g.fill();
    g.fillStyle = '#6e4a2c';
    g.beginPath(); g.roundRect(x - 12, y - 44, 24, 44, [11, 11, 0, 0]); g.fill();
    g.fillStyle = lit > 0.25 ? '#ffca6a' : '#bfe0ea';
    g.beginPath(); g.roundRect(x - 8, y - 112, 16, 20, 4); g.fill();
    // Four lattice sails turning in the west wind.
    g.save();
    g.translate(x, y - 158);
    g.rotate(t * 0.55 + 0.6);
    for (let i = 0; i < 4; i++) {
      g.save();
      g.rotate((i * Math.PI) / 2);
      g.strokeStyle = '#7a5a3a';
      g.lineWidth = 5;
      g.beginPath(); g.moveTo(0, 0); g.lineTo(0, -104); g.stroke();
      g.fillStyle = 'rgba(247,236,212,0.92)';
      g.beginPath();
      g.moveTo(3, -100); g.lineTo(30, -92); g.lineTo(28, -34); g.lineTo(3, -40);
      g.closePath(); g.fill();
      g.strokeStyle = 'rgba(122,90,58,0.6)';
      g.lineWidth = 2;
      for (let j = 1; j <= 3; j++) {
        g.beginPath();
        g.moveTo(3, -40 - j * 15); g.lineTo(29, -34 - j * 15);
        g.stroke();
      }
      g.restore();
    }
    g.fillStyle = '#5d4030';
    g.beginPath(); g.arc(0, 0, 10, 0, Math.PI * 2); g.fill();
    g.restore();
  } else if (lm.id === 'lighthouse') {
    shadowEllipse(g, x, y + 10, 58, 15, sun);
    // Rocks at the foot.
    g.fillStyle = '#7d8791';
    for (const [ox, oy, r] of [[-52, 6, 24], [48, 10, 28], [0, 16, 30]]) {
      g.beginPath(); g.ellipse(x + ox, y + oy, r, r * 0.55, 0, 0, Math.PI * 2); g.fill();
    }
    // Striped tapered tower.
    const towerH = 215;
    for (let i = 0; i < 5; i++) {
      const y0 = y - (towerH / 5) * i;
      const y1 = y - (towerH / 5) * (i + 1);
      const w0 = lerp(38, 24, i / 5);
      const w1 = lerp(38, 24, (i + 1) / 5);
      g.fillStyle = i % 2 ? '#f4efe2' : '#c93b3b';
      g.beginPath();
      g.moveTo(x - w0, y0); g.lineTo(x - w1, y1); g.lineTo(x + w1, y1); g.lineTo(x + w0, y0);
      g.closePath(); g.fill();
      g.fillStyle = 'rgba(90,60,40,0.14)';
      g.beginPath();
      g.moveTo(x, y0); g.lineTo(x, y1); g.lineTo(x + w1, y1); g.lineTo(x + w0, y0);
      g.closePath(); g.fill();
    }
    g.fillStyle = '#3a3a42';
    g.fillRect(x - 34, y - towerH - 10, 68, 12);
    for (let i = 0; i < 7; i++) g.fillRect(x - 32 + i * 10, y - towerH - 24, 4, 15);
    g.fillStyle = lit > 0.1 ? '#ffe9a8' : '#cfe8f2';
    g.beginPath(); g.roundRect(x - 17, y - towerH - 52, 34, 30, 5); g.fill();
    g.strokeStyle = '#3a3a42';
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = '#c93b3b';
    g.beginPath();
    g.moveTo(x - 26, y - towerH - 52); g.lineTo(x, y - towerH - 84); g.lineTo(x + 26, y - towerH - 52);
    g.closePath(); g.fill();
    g.fillStyle = '#5d4030';
    g.beginPath(); g.roundRect(x - 11, y - 42, 22, 42, [10, 10, 0, 0]); g.fill();
  } else if (lm.id === 'castle') {
    shadowEllipse(g, x, y + 10, 130, 22, sun);
    // Curtain wall with a broken gate arch.
    stoneWall(g, x - 118, y - 92, 236, 92, '#a8adb4');
    g.fillStyle = '#4a4a55';
    g.beginPath();
    g.moveTo(x - 30, y); g.lineTo(x - 30, y - 52);
    g.quadraticCurveTo(x, y - 84, x + 30, y - 52);
    g.lineTo(x + 30, y);
    g.closePath(); g.fill();
    // Battlements, some missing.
    g.fillStyle = '#969ca4';
    for (let i = 0; i < 9; i++) {
      if (i === 3 || i === 7) continue;
      g.fillRect(x - 116 + i * 27, y - 112, 18, 22);
    }
    // Two towers, one taller and cracked, ivy on the stones.
    for (const [tx, th, tw] of [[x - 128, 196, 58], [x + 96, 152, 52]]) {
      stoneWall(g, tx - tw / 2, y - th, tw, th, '#b0b5bc');
      g.fillStyle = '#969ca4';
      for (let i = 0; i < 3; i++) g.fillRect(tx - tw / 2 + i * (tw / 3), y - th - 18, tw / 3 - 6, 20);
      g.fillStyle = '#2e3440';
      g.beginPath(); g.roundRect(tx - 7, y - th + 34, 14, 26, [7, 7, 0, 0]); g.fill();
      g.fillStyle = 'rgba(90,140,70,0.75)';
      for (let i = 0; i < 7; i++) {
        g.beginPath();
        g.arc(tx - tw / 2 + 8 + ((i * 37) % (tw - 14)), y - 20 - ((i * 53) % (th - 60)), 9, 0, Math.PI * 2);
        g.fill();
      }
    }
    // A tattered banner still flies.
    g.strokeStyle = '#5d4030';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 128, y - 214); g.lineTo(x - 128, y - 262); g.stroke();
    g.fillStyle = '#7a4a8a';
    g.beginPath();
    const wave = Math.sin(t * 4) * 5;
    g.moveTo(x - 128, y - 262);
    g.quadraticCurveTo(x - 104, y - 258 + wave, x - 84, y - 250 + wave);
    g.quadraticCurveTo(x - 104, y - 242 + wave, x - 128, y - 240);
    g.closePath(); g.fill();
    g.fillStyle = '#ffd34d';
    g.beginPath(); g.arc(x - 112, y - 251 + wave * 0.6, 5, 0, Math.PI * 2); g.fill();
  } else if (lm.id === 'observatory') {
    shadowEllipse(g, x, y + 8, 76, 16, sun);
    stoneWall(g, x - 58, y - 96, 116, 96, '#cfc4ae');
    g.fillStyle = '#5d4030';
    g.beginPath(); g.roundRect(x - 12, y - 44, 24, 44, [11, 11, 0, 0]); g.fill();
    for (const wx of [x - 42, x + 26]) {
      g.fillStyle = lit > 0.2 ? '#ffca6a' : '#bfe0ea';
      g.beginPath(); g.roundRect(wx, y - 74, 16, 20, 4); g.fill();
    }
    // Copper dome with an open slit and the telescope nosing out.
    const dome = g.createLinearGradient(x - 64, y - 170, x + 64, y - 92);
    dome.addColorStop(0, '#7fb5a8');
    dome.addColorStop(0.6, '#4f8a7d');
    dome.addColorStop(1, '#38665c');
    g.fillStyle = dome;
    g.beginPath();
    g.arc(x, y - 96, 64, Math.PI, 0);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(30,70,60,0.5)';
    g.lineWidth = 3;
    for (let i = -2; i <= 2; i++) {
      g.beginPath();
      g.arc(x, y - 96, 64 - Math.abs(i) * 4, Math.PI + 0.4 + i * 0.42, Math.PI + 0.62 + i * 0.42);
      g.stroke();
    }
    g.fillStyle = '#20303c';
    g.beginPath();
    g.moveTo(x + 6, y - 96);
    g.lineTo(x + 30, y - 152);
    g.lineTo(x + 46, y - 144);
    g.lineTo(x + 24, y - 96);
    g.closePath(); g.fill();
    g.save();
    g.translate(x + 34, y - 148);
    g.rotate(-0.72);
    g.fillStyle = '#c9a44a';
    g.beginPath(); g.roundRect(-8, -52, 16, 62, 6); g.fill();
    g.fillStyle = '#8a6a2a';
    g.fillRect(-10, -58, 20, 12);
    g.fillStyle = '#bfe8ff';
    g.beginPath(); g.arc(0, -58, 6, 0, Math.PI * 2); g.fill();
    g.restore();
    g.fillStyle = '#ffd34d';
    g.beginPath(); g.arc(x - 40, y - 138, 5, 0, Math.PI * 2); g.fill();
  } else if (lm.id === 'shrine') {
    shadowEllipse(g, x, y + 12, 104, 18, sun);
    // Stepped stone platform.
    g.fillStyle = '#c9b18a';
    g.beginPath(); g.ellipse(x, y + 8, 118, 30, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#dbc39c';
    g.beginPath(); g.ellipse(x, y + 2, 94, 24, 0, 0, Math.PI * 2); g.fill();
    // Pillars, two fallen.
    for (const [px, ph] of [[-78, 118], [-40, 142], [40, 142], [78, 96]]) {
      stoneWall(g, x + px - 11, y - ph, 22, ph, '#d8c6a4');
      g.fillStyle = '#b89a6e';
      g.fillRect(x + px - 15, y - ph - 10, 30, 12);
    }
    g.save();
    g.translate(x + 66, y + 14);
    g.rotate(0.24);
    stoneWall(g, -42, -10, 84, 20, '#d0ba94');
    g.restore();
    // The sun disc, gold, slowly turning its rays.
    g.save();
    g.translate(x, y - 118);
    g.strokeStyle = '#e8a13c';
    g.lineWidth = 6;
    g.lineCap = 'round';
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.12;
      g.beginPath();
      g.moveTo(Math.cos(a) * 40, Math.sin(a) * 40);
      g.lineTo(Math.cos(a) * (i % 2 ? 54 : 64), Math.sin(a) * (i % 2 ? 54 : 64));
      g.stroke();
    }
    const sunGrad = g.createRadialGradient(-8, -8, 6, 0, 0, 40);
    sunGrad.addColorStop(0, '#ffe9a8');
    sunGrad.addColorStop(1, '#e8a13c');
    g.fillStyle = sunGrad;
    g.beginPath(); g.arc(0, 0, 38, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#b96f1e';
    g.beginPath(); g.arc(-11, -5, 4, 0, Math.PI * 2); g.fill();
    g.beginPath(); g.arc(11, -5, 4, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#b96f1e';
    g.lineWidth = 3.4;
    g.beginPath(); g.arc(0, 6, 13, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke();
    g.restore();
    stoneWall(g, x - 16, y - 84, 32, 84, '#d8c6a4');
  } else if (lm.id === 'pinewatch') {
    shadowEllipse(g, x, y + 6, 52, 13, sun);
    g.strokeStyle = '#6e4a2c';
    g.lineWidth = 9;
    g.lineCap = 'round';
    for (const [lx, tx] of [[-44, -26], [44, 26], [-30, -20], [30, 20]]) {
      g.beginPath(); g.moveTo(x + lx, y); g.lineTo(x + tx, y - 128); g.stroke();
    }
    g.lineWidth = 5;
    g.beginPath(); g.moveTo(x - 40, y - 40); g.lineTo(x + 36, y - 96); g.stroke();
    g.beginPath(); g.moveTo(x + 40, y - 40); g.lineTo(x - 36, y - 96); g.stroke();
    // Ladder.
    g.strokeStyle = '#8a6a45';
    g.lineWidth = 4;
    g.beginPath(); g.moveTo(x - 10, y); g.lineTo(x - 10, y - 128); g.stroke();
    g.beginPath(); g.moveTo(x + 10, y); g.lineTo(x + 10, y - 128); g.stroke();
    for (let i = 1; i < 7; i++) {
      g.beginPath(); g.moveTo(x - 10, y - i * 18); g.lineTo(x + 10, y - i * 18); g.stroke();
    }
    // Platform cabin and pointed roof.
    g.fillStyle = '#a37c50';
    g.fillRect(x - 52, y - 140, 104, 14);
    g.fillStyle = '#c9a877';
    g.fillRect(x - 40, y - 196, 80, 58);
    g.strokeStyle = 'rgba(110,80,50,0.55)';
    g.lineWidth = 3;
    for (let i = 1; i < 4; i++) {
      g.beginPath(); g.moveTo(x - 40, y - 196 + i * 15); g.lineTo(x + 40, y - 196 + i * 15); g.stroke();
    }
    g.fillStyle = lit > 0.2 ? '#ffca6a' : '#2e3440';
    g.beginPath(); g.roundRect(x - 13, y - 186, 26, 30, 5); g.fill();
    g.fillStyle = '#5d7a3a';
    g.beginPath();
    g.moveTo(x - 54, y - 194); g.lineTo(x, y - 248); g.lineTo(x + 54, y - 194);
    g.closePath(); g.fill();
    g.fillStyle = '#c93b3b';
    g.beginPath();
    const wave = Math.sin(t * 5) * 4;
    g.moveTo(x, y - 248);
    g.quadraticCurveTo(x + 22, y - 244 + wave, x + 38, y - 236 + wave);
    g.quadraticCurveTo(x + 20, y - 232 + wave, x, y - 234);
    g.closePath(); g.fill();
  } else if (lm.id === 'falls') {
    // Cliff shoulders and the falling water itself, stripes scrolling down.
    g.fillStyle = '#8d97a1';
    g.beginPath();
    g.moveTo(x - 150, y + 30);
    g.lineTo(x - 118, y - 150);
    g.lineTo(x - 52, y - 196);
    g.lineTo(x + 58, y - 196);
    g.lineTo(x + 122, y - 140);
    g.lineTo(x + 152, y + 30);
    g.closePath(); g.fill();
    g.fillStyle = '#a7b0b9';
    g.beginPath();
    g.moveTo(x - 118, y - 150); g.lineTo(x - 52, y - 196); g.lineTo(x - 20, y - 196);
    g.lineTo(x - 58, y - 60); g.lineTo(x - 96, y + 30); g.lineTo(x - 150, y + 30);
    g.closePath(); g.fill();
    g.fillStyle = '#5c9750';
    g.beginPath(); g.ellipse(x, y - 198, 96, 20, 0, 0, Math.PI * 2); g.fill();
    const fallGrad = g.createLinearGradient(0, y - 196, 0, y + 26);
    fallGrad.addColorStop(0, '#cdeefb');
    fallGrad.addColorStop(1, '#5fb2d4');
    g.fillStyle = fallGrad;
    g.beginPath();
    g.moveTo(x - 34, y - 196);
    g.quadraticCurveTo(x - 42, y - 80, x - 50, y + 24);
    g.lineTo(x + 50, y + 24);
    g.quadraticCurveTo(x + 42, y - 80, x + 34, y - 196);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.75)';
    g.lineWidth = 5;
    g.lineCap = 'round';
    for (let i = 0; i < 6; i++) {
      const fx = x - 32 + i * 13;
      const off = (t * 260 + i * 47) % 210;
      g.beginPath();
      g.moveTo(fx, y - 196 + off);
      g.lineTo(fx + (i - 2.5) * 2, y - 196 + off + 44);
      g.stroke();
    }
    // Foam pool and drifting mist.
    g.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 8; i++) {
      const fx = x - 58 + i * 16;
      g.beginPath();
      g.ellipse(fx, y + 30 + Math.sin(t * 3 + i * 1.4) * 3, 15, 6, 0, 0, Math.PI * 2);
      g.fill();
    }
    g.fillStyle = 'rgba(230,246,252,0.4)';
    for (let i = 0; i < 4; i++) {
      g.beginPath();
      g.ellipse(x - 40 + i * 27 + Math.sin(t * 0.9 + i) * 8, y + 6 - i * 9, 30, 11, 0, 0, Math.PI * 2);
      g.fill();
    }
  } else if (lm.id === 'harbor') {
    // Pier reaching into the sea, crates and barrels on the plaza.
    g.fillStyle = '#8a6a45';
    g.beginPath(); g.roundRect(x + 60, y + 60, 54, 190, 6); g.fill();
    g.strokeStyle = 'rgba(90,64,38,0.6)';
    g.lineWidth = 3;
    for (let i = 0; i < 9; i++) {
      g.beginPath(); g.moveTo(x + 60, y + 78 + i * 21); g.lineTo(x + 114, y + 78 + i * 21); g.stroke();
    }
    g.fillStyle = '#6e5436';
    for (const py of [y + 84, y + 150, y + 216]) {
      g.beginPath(); g.arc(x + 56, py, 7, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(x + 118, py, 7, 0, Math.PI * 2); g.fill();
    }
    for (const [cx, cy, s] of [[x - 150, y + 40, 34], [x - 112, y + 48, 28], [x - 132, y + 8, 26], [x + 170, y + 30, 30]]) {
      g.fillStyle = '#a37c50';
      g.fillRect(cx, cy - s, s, s);
      g.strokeStyle = '#7a5a3a';
      g.lineWidth = 3;
      g.strokeRect(cx, cy - s, s, s);
      g.beginPath(); g.moveTo(cx, cy - s); g.lineTo(cx + s, cy); g.stroke();
      g.beginPath(); g.moveTo(cx + s, cy - s); g.lineTo(cx, cy); g.stroke();
    }
    for (const [bx, by] of [[x + 215, y + 44], [x + 248, y + 50], [x - 205, y + 52]]) {
      g.fillStyle = '#8a5a3a';
      g.beginPath(); g.ellipse(bx, by - 18, 15, 19, 0, 0, Math.PI * 2); g.fill();
      g.strokeStyle = '#5d4030';
      g.lineWidth = 3;
      g.beginPath(); g.ellipse(bx, by - 26, 15, 5, 0, 0, Math.PI); g.stroke();
      g.beginPath(); g.ellipse(bx, by - 10, 15, 5, 0, 0, Math.PI); g.stroke();
    }
  } else if (lm.id === 'village') {
    // The well at the heart of the green, with a little roof and bucket.
    shadowEllipse(g, x, y + 66, 44, 11, sun);
    g.fillStyle = '#9aa0a8';
    g.beginPath(); g.ellipse(x, y + 58, 36, 15, 0, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#3f6f8c';
    g.beginPath(); g.ellipse(x, y + 54, 27, 10, 0, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#6e4a2c';
    g.lineWidth = 6;
    g.beginPath(); g.moveTo(x - 30, y + 58); g.lineTo(x - 30, y + 2); g.stroke();
    g.beginPath(); g.moveTo(x + 30, y + 58); g.lineTo(x + 30, y + 2); g.stroke();
    g.fillStyle = '#b5523c';
    g.beginPath();
    g.moveTo(x - 44, y + 4); g.lineTo(x, y - 30); g.lineTo(x + 44, y + 4);
    g.closePath(); g.fill();
    g.strokeStyle = '#5d4030';
    g.lineWidth = 2.6;
    g.beginPath(); g.moveTo(x, y - 6); g.lineTo(x, y + 34); g.stroke();
    g.fillStyle = '#8a6a45';
    g.beginPath(); g.roundRect(x - 8, y + 32, 16, 14, 3); g.fill();
    // Bunting between two poles over the green.
    g.strokeStyle = 'rgba(90,70,50,0.7)';
    g.lineWidth = 2.4;
    g.beginPath();
    g.moveTo(x - 150, y - 40);
    g.quadraticCurveTo(x, y + 6, x + 150, y - 40);
    g.stroke();
    const flagColors = ['#c94f4f', '#e8a13c', '#2e7d8c', '#7a4a8a', '#5d7a3a'];
    for (let i = 0; i < 11; i++) {
      const t2 = i / 10;
      const fx = lerp(x - 150, x + 150, t2);
      const fy = lerp(y - 40, y - 40, t2) + Math.sin(t2 * Math.PI) * 30 + Math.sin(t * 3 + i) * 2;
      g.fillStyle = flagColors[i % flagColors.length];
      g.beginPath();
      g.moveTo(fx - 8, fy); g.lineTo(fx + 8, fy); g.lineTo(fx, fy + 17);
      g.closePath(); g.fill();
    }
  }
}

function drawBeacon(g, beacon, lit, t, isObjective) {
  const { x, y } = beacon;
  g.fillStyle = 'rgba(30,44,26,0.3)';
  g.beginPath(); g.ellipse(x, y + 4, 34, 9, 0, 0, Math.PI * 2); g.fill();
  stoneWall(g, x - 17, y - 78, 34, 78, '#a89a86');
  g.fillStyle = '#6e5a44';
  g.beginPath();
  g.moveTo(x - 30, y - 78); g.lineTo(x + 30, y - 78); g.lineTo(x + 19, y - 98); g.lineTo(x - 19, y - 98);
  g.closePath(); g.fill();
  if (lit) {
    const flicker = Math.sin(t * 11 + x) * 4;
    const flame = g.createRadialGradient(x, y - 116, 4, x, y - 116, 34);
    flame.addColorStop(0, 'rgba(255,240,180,0.95)');
    flame.addColorStop(0.45, 'rgba(255,160,60,0.85)');
    flame.addColorStop(1, 'rgba(255,110,40,0)');
    g.fillStyle = flame;
    g.beginPath(); g.arc(x, y - 116, 34, 0, Math.PI * 2); g.fill();
    g.fillStyle = '#ffb347';
    g.beginPath();
    g.moveTo(x - 13, y - 96);
    g.quadraticCurveTo(x - 8, y - 128 + flicker, x, y - 142 + flicker);
    g.quadraticCurveTo(x + 9, y - 126 - flicker, x + 13, y - 96);
    g.closePath(); g.fill();
    g.fillStyle = '#ffe9a8';
    g.beginPath();
    g.moveTo(x - 6, y - 96);
    g.quadraticCurveTo(x, y - 122 + flicker, x + 6, y - 96);
    g.closePath(); g.fill();
  } else {
    g.fillStyle = '#4a4038';
    g.beginPath(); g.ellipse(x, y - 94, 17, 6, 0, 0, Math.PI * 2); g.fill();
    if (isObjective) {
      g.strokeStyle = 'rgba(255,211,77,0.9)';
      g.lineWidth = 3.4;
      g.beginPath();
      g.ellipse(x, y + 4, 46 + Math.sin(t * 4) * 5, 14, 0, 0, Math.PI * 2);
      g.stroke();
    }
  }
}

function drawShard(g, spot, t) {
  const bobY = Math.sin(t * 2.4 + spot.x * 0.02) * 7;
  const y = spot.y - 34 + bobY;
  const glow = g.createRadialGradient(spot.x, y, 2, spot.x, y, 52);
  glow.addColorStop(0, 'rgba(155,231,255,0.75)');
  glow.addColorStop(1, 'rgba(155,231,255,0)');
  g.fillStyle = glow;
  g.beginPath(); g.arc(spot.x, y, 52, 0, Math.PI * 2); g.fill();
  g.save();
  g.translate(spot.x, y);
  g.rotate(Math.sin(t * 1.8 + spot.x) * 0.35);
  g.fillStyle = '#bdefff';
  g.beginPath();
  g.moveTo(0, -26); g.lineTo(13, 0); g.lineTo(0, 26); g.lineTo(-13, 0);
  g.closePath(); g.fill();
  g.fillStyle = '#6fc7e8';
  g.beginPath();
  g.moveTo(0, -26); g.lineTo(13, 0); g.lineTo(0, 0);
  g.closePath(); g.fill();
  g.fillStyle = '#ffffff';
  g.beginPath(); g.arc(-3, -9, 3.4, 0, Math.PI * 2); g.fill();
  g.restore();
  // Sparkles rising off the crystal.
  g.fillStyle = 'rgba(200,242,255,0.9)';
  for (let i = 0; i < 3; i++) {
    const ph = (t * 0.7 + i / 3 + spot.x * 0.001) % 1;
    g.beginPath();
    g.arc(spot.x + Math.sin(ph * 9 + i) * 18, y + 16 - ph * 52, 2.6 * (1 - ph) + 0.8, 0, Math.PI * 2);
    g.fill();
  }
}

// ---- the whole frame ------------------------------------------------------------------

export function drawWorld(g, state, view) {
  const { w, h, camX, camY, zoom } = view;
  const t = state.t;
  const night = nightFactor(state.timeOfDay);
  const lit = clamp(night + (state.timeOfDay > 0.44 && state.timeOfDay < 0.58 ? 0.55 : 0), 0, 1);
  const sun = sunShadow(state.timeOfDay);
  const viewHalfW = w / zoom / 2 + 220;
  const viewHalfH = h / zoom / 2 + 260;
  const inView = (x, y, pad = 0) =>
    Math.abs(x - camX) < viewHalfW + pad && Math.abs(y - camY) < viewHalfH + pad;

  // Beyond the vale: deep water south, dark hills elsewhere.
  g.fillStyle = '#3d6b4a';
  g.fillRect(0, 0, w, h);

  g.save();
  g.translate(w / 2, h / 2);
  g.scale(zoom, zoom);
  g.translate(-camX, -camY);

  g.drawImage(state.world.terrain, 0, 0, WORLD.width, WORLD.height);

  // Animated sparkle on lake, river and sea: hashed points that twinkle.
  g.fillStyle = 'rgba(255,255,255,0.5)';
  for (let i = 0; i < 90; i++) {
    const hx = ((i * 733) % 3400) + Math.sin(i * 12.9) * 30;
    const hy = 180 + ((i * 1049) % 2150);
    if (!inView(hx, hy)) continue;
    const tw = Math.sin(t * 2.6 + i * 1.7);
    if (tw < 0.55) continue;
    // Only where the terrain is water-blue: cheap check against known waters.
    const onLake = ((hx - 1020) / 430) ** 2 + ((hy - 1980) / 265) ** 2 < 0.92;
    if (!onLake && hy < 2280) continue;
    g.globalAlpha = (tw - 0.55) * 1.4;
    g.beginPath();
    g.ellipse(hx, hy, 9, 2.6, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  const objective = objectiveFor(state);

  // Paw prints show while Biscuit is the errand.
  if (state.quest.idx === 3 && state.cat.state === 'lost') {
    g.fillStyle = 'rgba(90,64,40,0.55)';
    for (const paw of state.world.pawPrints) {
      g.save();
      g.translate(paw.x, paw.y);
      g.rotate(paw.angle);
      g.beginPath(); g.ellipse(0, 0, 6, 4.4, 0, 0, Math.PI * 2); g.fill();
      for (const toe of [-5, 0, 5]) {
        g.beginPath(); g.arc(7, toe, 2.1, 0, Math.PI * 2); g.fill();
      }
      g.restore();
    }
  }

  // Race gate: two banner poles and a ring at the current checkpoint.
  if (state.quest.idx === 4 && state.quest.stage === 1) {
    const gate = RACE_GATES[Math.min(state.quest.checkpoint, RACE_GATES.length - 1)];
    g.strokeStyle = 'rgba(255,211,77,0.95)';
    g.lineWidth = 5;
    g.beginPath();
    g.ellipse(gate.x, gate.y, 96 + Math.sin(t * 5) * 6, 30, 0, 0, Math.PI * 2);
    g.stroke();
    for (const side of [-92, 92]) {
      g.strokeStyle = '#5d4030';
      g.lineWidth = 6;
      g.beginPath(); g.moveTo(gate.x + side, gate.y); g.lineTo(gate.x + side, gate.y - 104); g.stroke();
      g.fillStyle = side < 0 ? '#c93b3b' : '#2e7d8c';
      g.beginPath();
      g.moveTo(gate.x + side, gate.y - 104);
      g.lineTo(gate.x + side + (side < 0 ? 40 : -40), gate.y - 92);
      g.lineTo(gate.x + side, gate.y - 80);
      g.closePath(); g.fill();
    }
  }

  // Everything standing, sorted by feet so overlap reads correctly.
  const drawables = [];
  const add = (y, fn) => drawables.push({ y, fn });
  const world = state.world;
  for (const tree of world.pines) {
    if (inView(tree.x, tree.y)) add(tree.y, () => drawPine(g, tree, sun, tree.x < 1050 && tree.y < 780));
  }
  for (const tree of world.oaks) {
    if (inView(tree.x, tree.y)) add(tree.y, () => drawOak(g, tree, sun));
  }
  for (const cactus of world.cacti) {
    if (!inView(cactus.x, cactus.y)) continue;
    add(cactus.y, () => {
      const s = cactus.s;
      shadowEllipse(g, cactus.x, cactus.y, 20 * s, 7 * s, sun);
      g.strokeStyle = '#4d8a5a';
      g.lineWidth = 13 * s;
      g.lineCap = 'round';
      g.beginPath(); g.moveTo(cactus.x, cactus.y); g.lineTo(cactus.x, cactus.y - 62 * s); g.stroke();
      g.lineWidth = 9 * s;
      g.beginPath();
      g.moveTo(cactus.x, cactus.y - 38 * s);
      g.quadraticCurveTo(cactus.x - 22 * s, cactus.y - 40 * s, cactus.x - 22 * s, cactus.y - 58 * s);
      g.stroke();
      g.beginPath();
      g.moveTo(cactus.x, cactus.y - 28 * s);
      g.quadraticCurveTo(cactus.x + 20 * s, cactus.y - 30 * s, cactus.x + 20 * s, cactus.y - 46 * s);
      g.stroke();
      g.fillStyle = '#e56b8a';
      g.beginPath(); g.arc(cactus.x, cactus.y - 66 * s, 5 * s, 0, Math.PI * 2); g.fill();
    });
  }
  for (const rock of world.rocks) {
    if (!inView(rock.x, rock.y)) continue;
    add(rock.y, () => {
      const s = rock.s;
      shadowEllipse(g, rock.x, rock.y, 24 * s, 8 * s, sun);
      g.fillStyle = '#8d97a1';
      g.beginPath();
      g.moveTo(rock.x - 24 * s, rock.y);
      g.lineTo(rock.x - 14 * s, rock.y - 24 * s);
      g.lineTo(rock.x + 6 * s, rock.y - 32 * s);
      g.lineTo(rock.x + 24 * s, rock.y - 12 * s);
      g.lineTo(rock.x + 22 * s, rock.y);
      g.closePath(); g.fill();
      g.fillStyle = '#a7b0b9';
      g.beginPath();
      g.moveTo(rock.x - 14 * s, rock.y - 24 * s);
      g.lineTo(rock.x + 6 * s, rock.y - 32 * s);
      g.lineTo(rock.x + 4 * s, rock.y - 8 * s);
      g.lineTo(rock.x - 10 * s, rock.y - 6 * s);
      g.closePath(); g.fill();
    });
  }
  for (const bush of world.bushes) {
    if (!inView(bush.x, bush.y)) continue;
    add(bush.y, () => {
      const s = bush.s;
      g.fillStyle = '#4d8a44';
      for (const [ox, oy, r] of [[0, -14, 17], [-14, -9, 12], [14, -9, 12]]) {
        g.beginPath(); g.arc(bush.x + ox * s, bush.y + oy * s, r * s, 0, Math.PI * 2); g.fill();
      }
      g.fillStyle = '#6fb254';
      g.beginPath(); g.arc(bush.x - 5 * s, bush.y - 20 * s, 10 * s, 0, Math.PI * 2); g.fill();
      if (bush.tone > 0.6) {
        g.fillStyle = '#e56b8a';
        for (let i = 0; i < 4; i++) {
          g.beginPath();
          g.arc(bush.x + Math.cos(i * 1.9 + bush.tone * 8) * 14 * s, bush.y - 14 * s + Math.sin(i * 2.3) * 7 * s, 3.2, 0, Math.PI * 2);
          g.fill();
        }
      }
    });
  }
  for (const tuft of world.wheatTufts) {
    if (!inView(tuft.x, tuft.y)) continue;
    add(tuft.y, () => {
      const sway = Math.sin(t * 2.2 + tuft.x * 0.05) * 3;
      g.strokeStyle = '#c99a34';
      g.lineWidth = 2.6;
      g.lineCap = 'round';
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.moveTo(tuft.x + i * 5, tuft.y);
        g.quadraticCurveTo(tuft.x + i * 6, tuft.y - 20, tuft.x + i * 7 + sway, tuft.y - 34);
        g.stroke();
      }
      g.fillStyle = '#e8c55e';
      for (let i = -2; i <= 2; i++) {
        g.beginPath();
        g.ellipse(tuft.x + i * 7 + sway, tuft.y - 36, 3.4, 6, i * 0.2, 0, Math.PI * 2);
        g.fill();
      }
    });
  }
  for (const fence of world.fences) {
    if (!inView(fence.x, fence.y)) continue;
    add(fence.y, () => {
      g.fillStyle = '#8a6a45';
      g.fillRect(fence.x - 4, fence.y - 30, 8, 32);
      g.fillStyle = '#a37c50';
      if (fence.vertical) {
        g.fillRect(fence.x - 3, fence.y - 26, 6, 62);
        g.fillRect(fence.x - 3, fence.y - 12, 6, 62);
      } else {
        g.fillRect(fence.x - 4, fence.y - 26, 66, 6);
        g.fillRect(fence.x - 4, fence.y - 12, 66, 6);
      }
    });
  }
  for (const house of world.houses) {
    if (inView(house.x, house.y, 80)) add(house.y, () => drawHouse(g, house, sun, lit));
  }
  for (const stall of world.stalls) {
    if (inView(stall.x, stall.y)) add(stall.y, () => drawStall(g, stall, sun));
  }
  for (const sign of world.signposts) {
    if (!inView(sign.x, sign.y)) continue;
    add(sign.y, () => {
      shadowEllipse(g, sign.x, sign.y, 16, 5, sun);
      g.fillStyle = '#6e4a2c';
      g.fillRect(sign.x - 3.5, sign.y - 52, 7, 54);
      g.fillStyle = '#a37c50';
      g.beginPath(); g.roundRect(sign.x - 30, sign.y - 74, 60, 17, 4); g.fill();
      g.beginPath(); g.roundRect(sign.x - 24, sign.y - 54, 48, 15, 4); g.fill();
      g.fillStyle = '#5d4030';
      g.beginPath(); g.arc(sign.x, sign.y - 65, 2.6, 0, Math.PI * 2); g.fill();
      g.beginPath(); g.arc(sign.x, sign.y - 47, 2.6, 0, Math.PI * 2); g.fill();
    });
  }
  for (const boat of world.mooredBoats) {
    if (inView(boat.x, boat.y)) {
      add(boat.y, () => drawBoat(g, { ...boat, speed: 0 }, state, false));
    }
  }
  for (const lm of LANDMARKS) {
    if (inView(lm.x, lm.y, 260)) add(lm.y + (lm.id === 'falls' ? 40 : 6), () => drawLandmark(g, lm, state, sun, lit));
  }
  BEACONS.forEach((beacon, i) => {
    if (!inView(beacon.x, beacon.y)) return;
    const isObj = objective && Math.abs(objective.x - beacon.x) < 4 && Math.abs(objective.y - beacon.y) < 4;
    add(beacon.y, () => drawBeacon(g, beacon, state.beaconsLit[i], t, isObj));
  });
  SHARD_SPOTS.forEach((spot, i) => {
    if (!state.shardsTaken[i] && inView(spot.x, spot.y)) add(spot.y, () => drawShard(g, spot, t));
  });
  for (const sheep of state.sheep) {
    if (inView(sheep.x, sheep.y)) add(sheep.y, () => drawSheep(g, sheep, t));
  }
  for (const npc of state.npcs) {
    if (inView(npc.x, npc.y)) add(npc.y, () => drawNpc(g, npc, t));
  }
  if (state.cat.state !== 'home' && inView(state.cat.x, state.cat.y)) {
    add(state.cat.y, () => drawCat(g, state.cat, t, state.cat.state === 'following'));
  }
  for (const wolf of state.wolves) {
    if (inView(wolf.x, wolf.y)) add(wolf.y, () => drawWolf(g, wolf, t));
  }
  for (const vehicle of state.vehicles) {
    if (!inView(vehicle.x, vehicle.y)) continue;
    const driving = state.player.inVehicle === vehicle.id;
    add(vehicle.y + 8, () => (vehicle.kind === 'cart'
      ? drawCart(g, vehicle, state, driving)
      : drawBoat(g, vehicle, state, driving)));
  }
  const p = state.player;
  if (!p.inVehicle) {
    add(p.y + 2, () => {
      if (p.invuln > 0 && Math.floor(t * 14) % 2 === 0) g.globalAlpha = 0.45;
      drawTraveler(g, p.x, p.y, {
        face: p.face, walkPhase: p.walkPhase, moving: p.moving, t,
        lantern: lit > 0.3, swimming: p.swimming, heroRing: true,
      });
      g.globalAlpha = 1;
    });
  }

  drawables.sort((a, b) => a.y - b.y);
  for (const d of drawables) d.fn();

  // Particles over the ground, under the light pass.
  for (const pt of state.particles) {
    if (!inView(pt.x, pt.y)) continue;
    const fade = 1 - pt.age / pt.life;
    g.globalAlpha = clamp(fade, 0, 1) * (pt.kind === 'smoke' || pt.kind === 'dust' ? 0.55 : 0.95);
    g.fillStyle = pt.color;
    const size = pt.kind === 'smoke' || pt.kind === 'dust' ? pt.size * (1.6 - fade * 0.6) : pt.size;
    g.beginPath();
    if (pt.kind === 'leaf') g.ellipse(pt.x, pt.y, size, size * 0.55, t * 3 + pt.x, 0, Math.PI * 2);
    else g.arc(pt.x, pt.y, size, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // Birds cross above everything, shadows sliding on the ground below them.
  for (const bird of state.birds) {
    if (!inView(bird.x, bird.y)) continue;
    const flap = Math.sin(bird.flap) * 7;
    g.strokeStyle = 'rgba(40,50,40,0.35)';
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(bird.x - 16, bird.y + 66);
    g.quadraticCurveTo(bird.x - 6, bird.y + 58, bird.x, bird.y + 64);
    g.quadraticCurveTo(bird.x + 6, bird.y + 58, bird.x + 16, bird.y + 66);
    g.stroke();
    g.strokeStyle = night > 0.5 ? 'rgba(200,210,235,0.8)' : '#33404f';
    g.lineWidth = 3.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(bird.x - 17, bird.y - flap);
    g.quadraticCurveTo(bird.x - 7, bird.y + 4, bird.x, bird.y);
    g.quadraticCurveTo(bird.x + 7, bird.y + 4, bird.x + 17, bird.y - flap);
    g.stroke();
  }

  // The objective beacon of light: a gold pillar you can steer by from anywhere
  // on screen, with a bouncing marker at its foot.
  if (objective && state.screen === 'play') {
    const pillar = g.createLinearGradient(0, objective.y - 340, 0, objective.y);
    pillar.addColorStop(0, 'rgba(255,211,77,0)');
    pillar.addColorStop(1, 'rgba(255,211,77,0.34)');
    g.fillStyle = pillar;
    g.beginPath();
    g.moveTo(objective.x - 26, objective.y);
    g.lineTo(objective.x - 9, objective.y - 340);
    g.lineTo(objective.x + 9, objective.y - 340);
    g.lineTo(objective.x + 26, objective.y);
    g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,211,77,0.9)';
    g.lineWidth = 3.6;
    g.beginPath();
    g.ellipse(objective.x, objective.y + 4, 40 + Math.sin(t * 4) * 6, 13, 0, 0, Math.PI * 2);
    g.stroke();
    const bounce = Math.abs(Math.sin(t * 3.4)) * 14;
    g.fillStyle = '#ffd34d';
    g.strokeStyle = '#8a6a1a';
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(objective.x, objective.y - 66 - bounce);
    g.lineTo(objective.x + 15, objective.y - 92 - bounce);
    g.lineTo(objective.x - 15, objective.y - 92 - bounce);
    g.closePath();
    g.fill(); g.stroke();
    g.fillStyle = '#5d430a';
    g.font = `900 17px ${FONT_UI}`;
    g.textAlign = 'center';
    g.fillText('!', objective.x, objective.y - 76 - bounce);
  }

  g.restore();

  // ---- light pass, in screen space -------------------------------------------
  const tint = dayTint(state.timeOfDay);
  if (tint.a > 0.005) {
    if (state.timeOfDay > 0.4 && state.timeOfDay < 0.6) {
      // Sunset washes stronger from the west.
      const grad = g.createLinearGradient(0, 0, w, h * 0.4);
      grad.addColorStop(0, `rgba(${tint.r},${tint.g},${tint.b},${tint.a + 0.1})`);
      grad.addColorStop(1, `rgba(90,60,120,${tint.a * 0.55})`);
      g.fillStyle = grad;
    } else {
      g.fillStyle = `rgba(${tint.r},${tint.g},${tint.b},${tint.a})`;
    }
    g.fillRect(0, 0, w, h);
  }
  // Stars come out with the night.
  if (night > 0.08) {
    for (let i = 0; i < 150; i++) {
      const sx = ((i * 613) % 1280) / 1280 * w;
      const sy = ((i * 389) % 620) / 720 * h;
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 2.3));
      g.fillStyle = `rgba(255,252,235,${night * tw * 0.9})`;
      const r = i % 9 === 0 ? 2.4 : 1.4;
      g.beginPath(); g.arc(sx, sy, r, 0, Math.PI * 2); g.fill();
    }
    // A crescent moon keeping watch in the corner of the sky.
    g.fillStyle = `rgba(246,240,214,${night * 0.95})`;
    g.beginPath(); g.arc(w - 120, 92, 27, 0, Math.PI * 2); g.fill();
    g.fillStyle = `rgba(16,24,58,${night * 0.92})`;
    g.beginPath(); g.arc(w - 106, 84, 23, 0, Math.PI * 2); g.fill();
  }

  // Glow pass back in world space: lantern, windows, beacons, the great beam.
  if (lit > 0.04) {
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(zoom, zoom);
    g.translate(-camX, -camY);
    g.globalCompositeOperation = 'lighter';
    const glow = (x, y, r, color, alpha) => {
      const grad = g.createRadialGradient(x, y, 2, x, y, r);
      grad.addColorStop(0, color.replace('A', String(alpha)));
      grad.addColorStop(1, color.replace('A', '0'));
      g.fillStyle = grad;
      g.beginPath(); g.arc(x, y, r, 0, Math.PI * 2); g.fill();
    };
    if (!p.inVehicle) glow(p.x + p.face * 18, p.y - 26, 215, 'rgba(255,196,96,A)', 0.34 * lit);
    for (const house of world.houses) {
      if (inView(house.x, house.y)) glow(house.x, house.y - house.h * 0.5, 105, 'rgba(255,180,90,A)', 0.16 * lit);
    }
    BEACONS.forEach((beacon, i) => {
      if (state.beaconsLit[i] && inView(beacon.x, beacon.y)) {
        glow(beacon.x, beacon.y - 116, 240, 'rgba(255,160,60,A)', 0.4 * Math.max(lit, 0.35));
      }
    });
    const lighthouse = LANDMARKS.find((l) => l.id === 'lighthouse');
    if (inView(lighthouse.x, lighthouse.y, 900)) {
      glow(lighthouse.x, lighthouse.y - 238, 150, 'rgba(255,233,168,A)', 0.5 * lit);
      // The rotating beam, two wedges sweeping the coast.
      const beamAngle = t * 0.45;
      for (const flip of [0, Math.PI]) {
        const a = beamAngle + flip;
        const grad = g.createRadialGradient(
          lighthouse.x, lighthouse.y - 238, 10,
          lighthouse.x, lighthouse.y - 238, 760,
        );
        grad.addColorStop(0, `rgba(255,240,190,${0.34 * lit})`);
        grad.addColorStop(1, 'rgba(255,240,190,0)');
        g.fillStyle = grad;
        g.beginPath();
        g.moveTo(lighthouse.x, lighthouse.y - 238);
        g.arc(lighthouse.x, lighthouse.y - 238, 760, a - 0.085, a + 0.085);
        g.closePath(); g.fill();
      }
    }
    const cart = state.vehicles[0];
    if (p.inVehicle === 'cart') {
      const hx = cart.x + Math.cos(cart.angle) * 54;
      const hy = cart.y + Math.sin(cart.angle) * 54;
      glow(hx, hy, 190, 'rgba(255,233,168,A)', 0.36 * lit);
      const grad = g.createRadialGradient(hx, hy, 6, hx, hy, 340);
      grad.addColorStop(0, `rgba(255,240,190,${0.3 * lit})`);
      grad.addColorStop(1, 'rgba(255,240,190,0)');
      g.fillStyle = grad;
      g.beginPath();
      g.moveTo(hx, hy);
      g.arc(hx, hy, 340, cart.angle - 0.3, cart.angle + 0.3);
      g.closePath(); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    g.restore();
  }

  // Vignette to settle the frame.
  const vig = g.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.42, w / 2, h / 2, Math.max(w, h) * 0.78);
  vig.addColorStop(0, 'rgba(20,26,18,0)');
  vig.addColorStop(1, 'rgba(20,26,18,0.26)');
  g.fillStyle = vig;
  g.fillRect(0, 0, w, h);

  drawNamePlates(g, state, view);
}

// Floating name plates in screen space so text stays crisp at any zoom:
// landmarks always, people when they are near enough to matter.
function drawNamePlates(g, state, view) {
  const { w, h, camX, camY, zoom } = view;
  const toScreen = (x, y) => [(x - camX) * zoom + w / 2, (y - camY) * zoom + h / 2];
  g.textAlign = 'center';
  for (const lm of LANDMARKS) {
    const [sx, sy] = toScreen(lm.x, lm.y - plateLift(lm.id));
    if (sx < -140 || sx > w + 140 || sy < -30 || sy > h + 30) continue;
    const found = state.discovered.includes(lm.id);
    g.font = `700 15px ${FONT_UI}`;
    const tw = g.measureText(lm.name).width + 24;
    g.fillStyle = found ? 'rgba(38,32,22,0.72)' : 'rgba(38,32,22,0.5)';
    g.beginPath();
    g.roundRect(sx - tw / 2, sy - 15, tw, 27, 13);
    g.fill();
    g.strokeStyle = found ? 'rgba(255,211,77,0.65)' : 'rgba(255,255,255,0.3)';
    g.lineWidth = 1.6;
    g.stroke();
    g.fillStyle = '#fff7e6';
    g.fillText(found ? lm.name : `?  ${lm.name}`, sx, sy + 4);
  }
  const p = state.player;
  for (const npc of state.npcs) {
    if (dist(p.x, p.y, npc.x, npc.y) > 400) continue;
    const [sx, sy] = toScreen(npc.x, npc.y - 84);
    if (sx < -80 || sx > w + 80 || sy < 0 || sy > h) continue;
    g.font = `600 12.5px ${FONT_UI}`;
    const tw = g.measureText(npc.name).width + 16;
    g.fillStyle = 'rgba(24,30,24,0.62)';
    g.beginPath();
    g.roundRect(sx - tw / 2, sy - 11, tw, 20, 10);
    g.fill();
    g.fillStyle = '#fdf6e3';
    g.fillText(npc.name, sx, sy + 3.5);
  }
  // A gold ring at the traveler's feet and a bold tag overhead, so the hero
  // reads in one second even when the frame shrinks to a thumbnail.
  if (!p.inVehicle) {
    const [fx, fy] = toScreen(p.x, p.y + 6);
    if (fx > -60 && fx < w + 60 && fy > 0 && fy < h) {
      g.strokeStyle = 'rgba(58,40,8,0.55)';
      g.lineWidth = 7;
      g.beginPath(); g.ellipse(fx, fy, 34, 13, 0, 0, Math.PI * 2); g.stroke();
      g.strokeStyle = '#ffd34d';
      g.lineWidth = 4.5;
      g.beginPath(); g.ellipse(fx, fy, 34, 13, 0, 0, Math.PI * 2); g.stroke();
    }
    const [sx, sy] = toScreen(p.x, p.y - 104);
    if (sx > -40 && sx < w + 40 && sy > 0 && sy < h) {
      g.font = `900 19px ${FONT_UI}`;
      const tw = g.measureText('YOU').width + 26;
      g.fillStyle = 'rgba(232,161,60,0.95)';
      g.strokeStyle = 'rgba(58,40,8,0.6)';
      g.lineWidth = 2;
      g.beginPath();
      g.roundRect(sx - tw / 2, sy - 16, tw, 30, 15);
      g.fill(); g.stroke();
      g.fillStyle = '#3a2808';
      g.fillText('YOU', sx, sy + 6.5);
    }
  }
  // The parked cart and skiff advertise themselves.
  for (const vehicle of state.vehicles) {
    if (p.inVehicle === vehicle.id) continue;
    if (dist(p.x, p.y, vehicle.x, vehicle.y) > 620) continue;
    const [sx, sy] = toScreen(vehicle.x, vehicle.y - 64);
    if (sx < -90 || sx > w + 90 || sy < 0 || sy > h) continue;
    const label = `${vehicle.name} · E`;
    g.font = `700 15px ${FONT_UI}`;
    const tw = g.measureText(label).width + 18;
    g.fillStyle = 'rgba(120,34,34,0.78)';
    g.beginPath();
    g.roundRect(sx - tw / 2, sy - 12, tw, 23, 11);
    g.fill();
    g.fillStyle = '#fff7e6';
    g.fillText(label, sx, sy + 4);
  }
}

function plateLift(id) {
  return {
    windmill: 292, lighthouse: 330, castle: 300, observatory: 228,
    shrine: 232, pinewatch: 292, falls: 248, harbor: 128, village: 196,
  }[id] ?? 180;
}
