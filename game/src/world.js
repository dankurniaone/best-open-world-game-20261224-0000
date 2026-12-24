// Saltmere Vale: the land itself. Biome shapes, the pre-painted terrain canvas the
// camera and the minimap share (so the map always matches the ground), and every
// tree, house, rock and signpost placed once at boot with a seeded hand.

import { WORLD, LANDMARKS, ROAD_NODES, ROADS, clamp, dist } from './config.js';

const NODE_BY_ID = new Map(ROAD_NODES.map((n) => [n.id, n]));

// The lake and the sea are the two swimmable waters; the river links falls to lake.
const LAKE = { x: 1020, y: 1980, rx: 430, ry: 265 };
const RIVER = [[1650, 430], [1560, 760], [1380, 1150], [1220, 1560], [1080, 1830]];
const SEA_Y = 2260;

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / len2, 0, 1);
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

// Every road segment, flattened once: used for painting, for the on-road speed
// bonus, and for keeping trees off the carriageway.
export const ROAD_SEGMENTS = [];
for (const road of ROADS) {
  for (let i = 0; i + 1 < road.length; i++) {
    const a = NODE_BY_ID.get(road[i]);
    const b = NODE_BY_ID.get(road[i + 1]);
    ROAD_SEGMENTS.push([a.x, a.y, b.x, b.y]);
  }
}

export function roadDistance(x, y) {
  let best = Infinity;
  for (const [ax, ay, bx, by] of ROAD_SEGMENTS) {
    const d = distToSegment(x, y, ax, ay, bx, by);
    if (d < best) best = d;
  }
  return best;
}

export function onRoad(x, y) {
  return roadDistance(x, y) < 46;
}

export function isWater(x, y) {
  const inLake = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2 < 1;
  if (inLake) return true;
  if (y > SEA_Y + Math.sin(x * 0.004) * 26) return true;
  for (let i = 0; i + 1 < RIVER.length; i++) {
    if (distToSegment(x, y, RIVER[i][0], RIVER[i][1], RIVER[i + 1][0], RIVER[i + 1][1]) < 34) return true;
  }
  return false;
}

// Which country the player is standing in. Order matters: water and shore first,
// then the named regions, then plain meadow as the vale's default green.
export function biomeAt(x, y) {
  if (isWater(x, y)) return 'water';
  if (y > SEA_Y - 120) return 'sand';
  const lakeEdge = ((x - LAKE.x) / (LAKE.rx + 55)) ** 2 + ((y - LAKE.y) / (LAKE.ry + 55)) ** 2;
  if (lakeEdge < 1) return 'sand';
  if (x < 980 && y < 720) return 'snow';
  if (x > 2620 && y > 780 && y < 1780) return 'desert';
  if (x < 1180 && y < 1450) return 'forest';
  if (y < 620 && x < 2300) return 'forest';
  if ((x > 1960 && x < 2680 && y > 820 && y < 1420) || (x > 1020 && x < 1500 && y > 820 && y < 1120)) return 'wheat';
  return 'meadow';
}

export function regionAt(x, y) {
  for (const lm of LANDMARKS) {
    if (dist(x, y, lm.x, lm.y) < lm.discoverRadius * 0.92) return lm.name;
  }
  const b = biomeAt(x, y);
  if (b === 'forest') return 'Pinewood';
  if (b === 'snow') return 'The Snowy Peak';
  if (b === 'desert') return 'Red Dunes';
  if (b === 'wheat') return 'Golden Wheatfields';
  if (b === 'water') return y > SEA_Y - 200 ? 'Saltmere Sea' : 'Mirror Lake';
  if (b === 'sand') return 'The South Shore';
  return 'Emerald Meadow';
}

// ---- terrain painting ---------------------------------------------------------
// Painted once at half scale into an offscreen canvas. The camera blits the visible
// slice each frame and the minimap and full map draw the same canvas small, which
// is why the map can be trusted: it is literally a picture of the ground.

const BIOME_FILL = {
  meadow: '#69a84f',
  forest: '#4d8a44',
  wheat: '#dcb54e',
  desert: '#d9905a',
  snow: '#eef3f6',
  sand: '#ecd9a3',
  water: '#3f8fb5',
};

function paintTerrain(rand) {
  const scale = 0.5;
  const c = document.createElement('canvas');
  c.width = WORLD.width * scale;
  c.height = WORLD.height * scale;
  const g = c.getContext('2d');
  g.scale(scale, scale);

  // Base meadow, then soft-edged biome blobs so borders feel grown, not tiled.
  g.fillStyle = BIOME_FILL.meadow;
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  const blob = (x, y, rx, ry, color, alpha = 1) => {
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.beginPath();
    g.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
    g.fill();
    g.restore();
  };
  // Snowy peak north-west, with a rocky shoulder.
  blob(430, 300, 720, 470, '#cfdde6');
  blob(380, 260, 560, 380, BIOME_FILL.snow);
  blob(300, 190, 330, 230, '#ffffff');
  // Pinewood west and along the north.
  blob(560, 980, 640, 620, BIOME_FILL.forest);
  blob(1150, 420, 780, 360, '#548f49');
  blob(2050, 300, 620, 300, '#5c9750');
  // Wheat country east and west of the village, in field blocks.
  const field = (x, y, w, h, tone) => {
    g.fillStyle = tone;
    g.beginPath();
    g.roundRect(x, y, w, h, 26);
    g.fill();
    g.strokeStyle = 'rgba(146,104,32,0.35)';
    g.lineWidth = 3;
    for (let lx = x + 22; lx < x + w - 8; lx += 30) {
      g.beginPath(); g.moveTo(lx, y + 10); g.lineTo(lx, y + h - 10); g.stroke();
    }
  };
  field(2010, 860, 620, 300, '#e3bc55');
  field(2050, 1190, 560, 240, '#d9ae45');
  field(1060, 850, 400, 240, '#e0b84e');
  field(2260, 560, 380, 220, '#dcb54e');
  // Red desert east, dune shading in long arcs.
  blob(3120, 1280, 560, 560, BIOME_FILL.desert);
  blob(3180, 1180, 430, 430, '#e09c60');
  g.strokeStyle = 'rgba(168,94,44,0.45)';
  g.lineWidth = 7;
  for (let i = 0; i < 9; i++) {
    g.beginPath();
    g.arc(2920 + i * 62, 950 + i * 96, 150 + i * 14, Math.PI * 0.15, Math.PI * 0.85);
    g.stroke();
  }
  // Meadow mottling: hundreds of soft patches so no field reads as flat colour.
  for (let i = 0; i < 900; i++) {
    const x = rand() * WORLD.width;
    const y = rand() * WORLD.height;
    const b = biomeAt(x, y);
    if (b === 'water') continue;
    const tones = {
      meadow: ['#74b257', '#5f9c47', '#82bc63'],
      forest: ['#457d3c', '#578f4b'],
      wheat: ['#e8c55e', '#d2a83f'],
      desert: ['#e2a468', '#cf834e'],
      snow: ['#ffffff', '#e2ecf2'],
      sand: ['#f2e2b2', '#e4cd8f'],
    }[b];
    blob(x, y, 26 + rand() * 90, 16 + rand() * 52, tones[Math.floor(rand() * tones.length)], 0.5);
  }
  // Flower drifts in the meadow.
  for (let i = 0; i < 260; i++) {
    const x = 900 + rand() * 1700;
    const y = 800 + rand() * 1150;
    if (biomeAt(x, y) !== 'meadow' || onRoad(x, y)) continue;
    g.fillStyle = ['#ffffff', '#ffd34d', '#f2a7c3', '#b79ced'][Math.floor(rand() * 4)];
    for (let j = 0; j < 5; j++) {
      g.beginPath();
      g.arc(x + (rand() - 0.5) * 34, y + (rand() - 0.5) * 22, 3.2, 0, Math.PI * 2);
      g.fill();
    }
  }
  // Sandy shore, then the sea with a foam edge.
  g.fillStyle = BIOME_FILL.sand;
  g.beginPath();
  g.moveTo(0, SEA_Y - 110);
  for (let x = 0; x <= WORLD.width; x += 90) g.lineTo(x, SEA_Y - 110 + Math.sin(x * 0.004) * 26);
  g.lineTo(WORLD.width, WORLD.height);
  g.lineTo(0, WORLD.height);
  g.closePath();
  g.fill();
  const seaGrad = g.createLinearGradient(0, SEA_Y, 0, WORLD.height);
  seaGrad.addColorStop(0, '#4fa8c4');
  seaGrad.addColorStop(1, '#2b6f96');
  g.fillStyle = seaGrad;
  g.beginPath();
  g.moveTo(0, SEA_Y);
  for (let x = 0; x <= WORLD.width; x += 90) g.lineTo(x, SEA_Y + Math.sin(x * 0.004) * 26);
  g.lineTo(WORLD.width, WORLD.height);
  g.lineTo(0, WORLD.height);
  g.closePath();
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = 6;
  g.beginPath();
  for (let x = 0; x <= WORLD.width; x += 60) {
    const y = SEA_Y + Math.sin(x * 0.004) * 26;
    if (x === 0) g.moveTo(x, y); else g.lineTo(x, y);
  }
  g.stroke();
  // Mirror Lake with a pale rim, and the river running down from the falls.
  blob(LAKE.x, LAKE.y, LAKE.rx + 42, LAKE.ry + 42, BIOME_FILL.sand);
  const lakeGrad = g.createRadialGradient(LAKE.x - 90, LAKE.y - 70, 60, LAKE.x, LAKE.y, LAKE.rx);
  lakeGrad.addColorStop(0, '#63b8d2');
  lakeGrad.addColorStop(1, '#35799f');
  g.fillStyle = lakeGrad;
  g.beginPath();
  g.ellipse(LAKE.x, LAKE.y, LAKE.rx, LAKE.ry, 0, 0, Math.PI * 2);
  g.fill();
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.strokeStyle = '#4fa3c2';
  g.lineWidth = 62;
  g.beginPath();
  RIVER.forEach(([x, y], i) => (i === 0 ? g.moveTo(x, y) : g.lineTo(x, y)));
  g.stroke();
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 16;
  g.beginPath();
  RIVER.forEach(([x, y], i) => (i === 0 ? g.moveTo(x - 8, y) : g.lineTo(x - 8, y)));
  g.stroke();
  // Village green and harbor plaza: worn earth where feet gather.
  blob(1650, 1280, 330, 240, '#8fae57', 0.85);
  blob(1650, 1300, 210, 150, '#c9b183', 0.9);
  blob(1900, 2050, 300, 150, '#d8c08e', 0.95);

  // Roads last, over everything except water crossings: pale casing, warm dirt,
  // dashed center wear. This is the route the whole game hangs on.
  const drawRoads = (width, style, dash) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.setLineDash(dash);
    for (const road of ROADS) {
      g.beginPath();
      road.forEach((id, i) => {
        const n = NODE_BY_ID.get(id);
        if (i === 0) g.moveTo(n.x, n.y); else g.lineTo(n.x, n.y);
      });
      g.stroke();
    }
    g.setLineDash([]);
  };
  drawRoads(64, 'rgba(120,92,58,0.55)', []);
  drawRoads(52, '#d9bd8a', []);
  drawRoads(40, '#e6cc9c', []);
  drawRoads(5, 'rgba(150,116,70,0.6)', [26, 30]);
  // Wheel ruts.
  drawRoads(3, 'rgba(140,108,64,0.35)', [90, 14]);

  // Wooden bridge where the south road crosses the river tail.
  g.save();
  g.translate(1300, 1620);
  g.rotate(0.5);
  g.fillStyle = '#8a6a45';
  g.beginPath(); g.roundRect(-86, -34, 172, 68, 8); g.fill();
  g.strokeStyle = '#6e5436';
  g.lineWidth = 4;
  for (let x = -76; x <= 76; x += 19) {
    g.beginPath(); g.moveTo(x, -34); g.lineTo(x, 34); g.stroke();
  }
  g.restore();

  return c;
}

// ---- placed scenery -------------------------------------------------------------

function scatter(rand, count, accept) {
  const out = [];
  let guard = count * 30;
  while (out.length < count && guard-- > 0) {
    const x = 60 + rand() * (WORLD.width - 120);
    const y = 60 + rand() * (WORLD.height - 120);
    if (accept(x, y)) out.push({ x, y, s: 0.8 + rand() * 0.55, lean: (rand() - 0.5) * 0.14, tone: rand() });
  }
  return out;
}

const clearOfSites = (x, y, pad = 130) =>
  LANDMARKS.every((lm) => dist(x, y, lm.x, lm.y) > pad) && roadDistance(x, y) > 62 && !isWater(x, y);

export function buildWorld(rand) {
  const terrain = paintTerrain(rand);

  const pines = scatter(rand, 400, (x, y) => {
    const b = biomeAt(x, y);
    return (b === 'forest' || b === 'snow') && clearOfSites(x, y, 235);
  });
  const oaks = scatter(rand, 125, (x, y) => {
    const b = biomeAt(x, y);
    return b === 'meadow' && clearOfSites(x, y, 190) && dist(x, y, 1650, 1280) > 400;
  });
  const cacti = scatter(rand, 46, (x, y) => biomeAt(x, y) === 'desert' && clearOfSites(x, y, 100));
  const rocks = scatter(rand, 130, (x, y) => clearOfSites(x, y, 90) && biomeAt(x, y) !== 'wheat');
  const bushes = scatter(rand, 170, (x, y) => clearOfSites(x, y, 80) && biomeAt(x, y) !== 'desert' && biomeAt(x, y) !== 'snow');
  const wheatTufts = scatter(rand, 240, (x, y) => biomeAt(x, y) === 'wheat' && roadDistance(x, y) > 58);

  // Emberwick houses around the green, roofs in warm reds and browns.
  const houseSpots = [
    [1480, 1130], [1600, 1090], [1740, 1105], [1860, 1160], [1460, 1300],
    [1880, 1320], [1520, 1470], [1660, 1500], [1800, 1460], [1390, 1190],
    [1940, 1240], [1585, 1205], [1760, 1245],
  ];
  const roofTones = ['#b5523c', '#a34a38', '#c4622f', '#8c5a3a', '#b5523c', '#96502f'];
  const wallTones = ['#f3e5c8', '#eed9b8', '#f7ecd4', '#e9d3ae'];
  const houses = houseSpots.map(([x, y], i) => ({
    x, y, w: 104 + (i % 3) * 16, h: 74 + (i % 2) * 14,
    roof: roofTones[i % roofTones.length],
    wall: wallTones[i % wallTones.length],
    chimney: i % 2 === 0,
  }));
  // Harbor stalls with striped awnings along the plaza.
  const stalls = [
    { x: 1740, y: 1990, awning: '#c94f4f' }, { x: 1860, y: 1970, awning: '#2e7d8c' },
    { x: 1980, y: 1995, awning: '#e8a13c' }, { x: 1800, y: 2120, awning: '#5d7a3a' },
    { x: 2050, y: 2090, awning: '#7a4a8a' },
  ];
  // Fences along the sheep meadow and the wheat edge.
  const fences = [];
  for (let x = 1120; x <= 1620; x += 62) fences.push({ x, y: 1560 });
  for (let x = 2020; x <= 2560; x += 62) fences.push({ x, y: 1185 });
  for (let y = 900; y <= 1180; y += 62) fences.push({ x: 1990, y, vertical: true });

  const signposts = [
    { x: 1285, y: 1175, text: 'West: Windmill Hill and Pinewood. East: Emberwick. South: Mirror Lake.' },
    { x: 1695, y: 1375, text: 'South: Harbor Market. East: wheatfields, Castle Ruin, the red dunes.' },
    { x: 2155, y: 865, text: 'North-east: Castle Ruin. East: Sun Shrine. West: Emberwick.' },
    { x: 2660, y: 1640, text: 'East: Lighthouse Point. West: Harbor Market. North: Sun Shrine.' },
    { x: 790, y: 720, text: 'North: Pinewatch Tower. East: Crystal Falls. Wolves after dark.' },
  ];
  // Paw prints from the village edge into Pinewood, Biscuit's trail.
  const pawPrints = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    pawPrints.push({
      x: 1420 + (820 - 1420) * t + Math.sin(t * 9) * 46,
      y: 1120 + (880 - 1120) * t + (i % 2 ? 13 : -13),
      angle: Math.atan2(880 - 1120, 820 - 1420),
    });
  }
  // Moored boats bobbing at the harbor pier (scenery; the skiff is drivable).
  const mooredBoats = [
    { x: 1720, y: 2285, angle: 0.3, hull: '#7a4a3a' },
    { x: 2220, y: 2310, angle: -0.2, hull: '#31517d' },
    { x: 2560, y: 2290, angle: 0.15, hull: '#5d7a3a' },
  ];

  return { terrain, pines, oaks, cacti, rocks, bushes, wheatTufts, houses, stalls, fences, signposts, pawPrints, mooredBoats };
}
