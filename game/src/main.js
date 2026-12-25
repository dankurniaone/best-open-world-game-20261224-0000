// Saltmere Vale: boot, game state, the update loop, quests in play, saving, and the
// staged scenes behind ?shot=hero|map|drive|night that the screenshots are taken from.
// The world itself lives in world.js, painting in render.js and hud.js, quest data and
// road routing in quests.js. This file owns everything that changes over time.

import { WORLD, LANDMARKS, BEACONS, SHARD_SPOTS, NPC_DEFS, clamp, dist, lerp } from './config.js';
import { buildWorld, biomeAt, isWater, onRoad, regionAt } from './world.js';
import { objectiveFor, routeBetween, QUEST_COUNT } from './quests.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { drawWorld } from './render.js';
import { drawHud, drawFullMap, drawTitle, drawHelp, drawDialogue } from './hud.js';

const SAVE_KEY = 'saltmere-vale.save.v1';
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const params = new URLSearchParams(window.location.search);
const shotName = params.get('shot');
const seed = Number.parseInt(params.get('seed') ?? '7', 10) || 7;

// A small seeded generator so scenery, sheep and staged shots land the same way every load.
function makeRandom(startSeed) {
  let s = startSeed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}
const rand = makeRandom(seed * 7919 + 13);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];

function freshState() {
  const world = buildWorld(makeRandom(seed * 104729 + 5));
  return {
    world,
    screen: 'title', // title | play
    paused: false,
    mapOpen: false,
    helpOpen: false,
    t: 0, // seconds of play, drives every animation
    timeOfDay: 0.36, // 0 dawn, 0.25 noon, 0.5 dusk, 0.75 midnight
    day: 1,
    cam: { x: 1650, y: 1250, zoom: 0.86 },
    player: {
      x: 1560, y: 1405, vx: 0, vy: 0, face: 1, walkPhase: 0, moving: false, sprinting: false,
      hp: 5, maxHp: 5, stamina: 1, level: 1, xp: 0, coins: 12, invuln: 0,
      inVehicle: null, hasLantern: true, hasBoots: false, swimming: false, stepTimer: 0,
    },
    vehicles: [
      { id: 'cart', kind: 'cart', name: 'Red Roadster Cart', x: 1745, y: 1420, angle: -0.5, speed: 0, steer: 0 },
      { id: 'boat', kind: 'boat', name: 'Harbor Skiff', x: 2010, y: 2320, angle: 0.2, speed: 0, steer: 0 },
    ],
    npcs: NPC_DEFS.map((d, i) => ({
      ...d, x: d.home[0], y: d.home[1], tx: d.home[0], ty: d.home[1],
      wait: rand() * 3, walkPhase: rand() * 6, face: i % 2 ? 1 : -1, moving: false,
    })),
    sheep: Array.from({ length: 16 }, (_, i) => {
      const meadow = i < 9;
      const x = meadow ? 1180 + rand() * 520 : 2050 + rand() * 480;
      const y = meadow ? 1520 + rand() * 320 : 980 + rand() * 300;
      return { x, y, tx: x, ty: y, wait: rand() * 4, face: rand() > 0.5 ? 1 : -1, graze: rand() * 6 };
    }),
    birds: Array.from({ length: 9 }, () => ({
      x: rand() * WORLD.width, y: 200 + rand() * 900, vx: 55 + rand() * 45, flap: rand() * 6,
    })),
    wolves: [],
    particles: [],
    quest: { idx: 0, stage: 0, count: 0, timer: 0, checkpoint: 0 },
    beaconsLit: BEACONS.map(() => false),
    shardsTaken: SHARD_SPOTS.map(() => false),
    discovered: [],
    cat: { state: 'lost', x: 820, y: 860 }, // lost | following | home
    banner: null, // { title, sub, until }
    dialogue: null, // { name, text, until }
    location: 'Emberwick Village',
    locationUntil: 0,
    toast: null,
    finished: false,
    route: [],
    routeTimer: 0,
    chirpTimer: 2,
    smokeTimer: 0,
    shake: 0,
  };
}

let state = freshState();
const input = createInput(canvas);
const audio = createAudio();

function isNight(s = state) {
  return s.timeOfDay > 0.56 && s.timeOfDay < 0.94;
}

function showBanner(title, sub, seconds = 3.4) {
  state.banner = { title, sub, until: state.t + seconds };
}

function say(name, text, seconds = 4.6) {
  state.dialogue = { name, text, until: state.t + seconds };
}

function gainXp(amount) {
  const p = state.player;
  p.xp += amount;
  const need = 60 + (p.level - 1) * 45;
  if (p.xp >= need) {
    p.xp -= need;
    p.level += 1;
    p.maxHp = Math.min(8, p.maxHp + (p.level % 2 === 0 ? 1 : 0));
    p.hp = p.maxHp;
    showBanner(`LEVEL ${p.level}`, 'You feel steadier on the road. Hearts refilled.');
    audio.fanfare();
  }
}

function completeQuest(rewardCoins, rewardXp, message) {
  state.player.coins += rewardCoins;
  gainXp(rewardXp);
  audio.fanfare();
  state.quest.idx += 1;
  state.quest.stage = 0;
  state.quest.count = 0;
  state.quest.checkpoint = 0;
  state.routeTimer = 0;
  if (state.quest.idx >= QUEST_COUNT) {
    state.finished = true;
    showBanner('THE VALE IS YOURS', `${message} Every errand done. Roam free, traveler.`, 6);
  } else {
    showBanner('QUEST COMPLETE', `${message}  +${rewardCoins} coins`, 4.2);
  }
  saveGame();
}

// ---- saving -----------------------------------------------------------------

function saveGame() {
  if (shotName) return;
  try {
    const p = state.player;
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      quest: state.quest, coins: p.coins, level: p.level, xp: p.xp, maxHp: p.maxHp,
      hasBoots: p.hasBoots, discovered: state.discovered, shardsTaken: state.shardsTaken,
      beaconsLit: state.beaconsLit, cat: state.cat.state, day: state.day,
      x: Math.round(p.x), y: Math.round(p.y),
    }));
  } catch { /* storage off: the visit still plays fine */ }
}

function loadGame() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return;
    const s = JSON.parse(raw);
    state.quest = s.quest ?? state.quest;
    state.player.coins = s.coins ?? 12;
    state.player.level = s.level ?? 1;
    state.player.xp = s.xp ?? 0;
    state.player.maxHp = s.maxHp ?? 5;
    state.player.hp = state.player.maxHp;
    state.player.hasBoots = !!s.hasBoots;
    state.discovered = s.discovered ?? [];
    state.shardsTaken = s.shardsTaken ?? state.shardsTaken;
    state.beaconsLit = s.beaconsLit ?? state.beaconsLit;
    if (s.cat) state.cat.state = s.cat;
    state.day = s.day ?? 1;
    if (Number.isFinite(s.x)) { state.player.x = s.x; state.player.y = s.y; }
    if (state.quest.idx >= QUEST_COUNT) state.finished = true;
  } catch { /* a broken save just starts fresh */ }
}

// ---- interaction ------------------------------------------------------------
// Space talks and uses things. One function reads the quest stage and the nearest
// person or object, so every errand resolves in exactly one place.

function nearestNpc(maxDist) {
  let best = null;
  let bestD = maxDist;
  for (const npc of state.npcs) {
    const d = dist(state.player.x, state.player.y, npc.x, npc.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  return best;
}

function interact() {
  const p = state.player;
  const q = state.quest;
  const npc = nearestNpc(95);

  // Quest beats first: they are why the player walked here.
  if (q.idx === 0 && q.stage === 0 && npc?.id === 'mara') {
    q.stage = 1;
    say('Mara the Baker', 'A parcel of seed cakes for old Tomas at Lighthouse Point. Follow the coast road south, then east. Mind the cart, it is yours to borrow.');
    audio.chime();
    return;
  }
  if (q.idx === 0 && q.stage === 1 && npc?.id === 'tomas') {
    say('Tomas the Keeper', 'Seed cakes! Still warm. You crossed half the vale for these. Take some coin, and light my beacons next if you are willing.');
    completeQuest(30, 40, 'Parcel delivered to Lighthouse Point.');
    return;
  }
  if (q.idx === 1) {
    const i = BEACONS.findIndex((b, j) => !state.beaconsLit[j] && dist(p.x, p.y, b.x, b.y) < 95);
    if (i >= 0) {
      state.beaconsLit[i] = true;
      q.count = state.beaconsLit.filter(Boolean).length;
      burst(BEACONS[i].x, BEACONS[i].y - 60, '#ffb347', 26);
      audio.chime();
      if (q.count >= 3) {
        state.player.hasBoots = true;
        completeQuest(45, 55, 'All three beacons lit. Sprint boots unlocked, hold Shift.');
      } else {
        showBanner('BEACON LIT', `${BEACONS[i].name} burns bright. ${q.count} of 3 lit.`);
      }
      saveGame();
      return;
    }
  }
  if (q.idx === 3 && q.stage === 0 && npc?.id === 'pip') {
    q.stage = 1;
    say('Pip', 'My cat Biscuit ran into Pinewood! Follow the paw prints north-west of the village. Please bring her back.');
    audio.chime();
    return;
  }
  if (q.idx === 3 && q.stage === 1 && state.cat.state === 'lost' && dist(p.x, p.y, state.cat.x, state.cat.y) < 80) {
    state.cat.state = 'following';
    q.stage = 2;
    say('Biscuit', 'Mrrp. (She decides you are acceptable and trots at your heels.)');
    audio.pop();
    return;
  }
  if (q.idx === 3 && q.stage === 2 && npc?.id === 'pip') {
    state.cat.state = 'home';
    say('Pip', 'Biscuit! You found her. Here, my whole marble money. You are the best traveler in the vale.');
    completeQuest(35, 50, 'Biscuit is home safe.');
    return;
  }
  if (q.idx === 4 && q.stage === 0 && npc?.id === 'bram') {
    q.stage = 1;
    q.checkpoint = 0;
    q.timer = 95;
    say('Bram the Carter', 'Road loop, full circle, through every checkpoint gate. Ninety-five seconds. Take the cart, roads are fast, grass is not. GO!');
    audio.chime();
    return;
  }
  if (q.idx === 5 && q.stage === 0 && npc?.id === 'sella') {
    q.stage = 1;
    say('Sella the Fisher', 'One silver trout for the astronomer up at the observatory. She pays in coin and star gossip. North-east, up the hill road.');
    audio.chime();
    return;
  }
  if (q.idx === 5 && q.stage === 1 && npc?.id === 'noor') {
    say('Noor the Astronomer', 'A silver trout, and still cold. Sit a moment: tonight the vale looks like a map of itself. That is the whole secret.');
    completeQuest(60, 80, 'Fish delivered to Star Observatory.');
    return;
  }

  // Plain conversation for everyone else, and for quest givers between beats.
  if (npc) {
    say(npc.name, pick(npc.lines));
    audio.pop();
    return;
  }
  // Shrine heals, signposts read, stalls chatter.
  const shrine = LANDMARKS.find((l) => l.id === 'shrine');
  if (dist(p.x, p.y, shrine.x, shrine.y) < 110) {
    p.hp = p.maxHp;
    burst(shrine.x, shrine.y - 40, '#ffe08a', 30);
    showBanner('SUN SHRINE', 'Warm light. Hearts refilled.');
    audio.chime();
    return;
  }
  for (const sign of state.world.signposts) {
    if (dist(p.x, p.y, sign.x, sign.y) < 80) {
      say('Signpost', sign.text);
      audio.pop();
      return;
    }
  }
}

function toggleVehicle() {
  const p = state.player;
  if (p.inVehicle) {
    const v = state.vehicles.find((x) => x.id === p.inVehicle);
    p.inVehicle = null;
    p.x = v.x + Math.cos(v.angle + Math.PI / 2) * 46;
    p.y = v.y + Math.sin(v.angle + Math.PI / 2) * 46;
    v.speed = 0;
    audio.engine(0, false);
    return;
  }
  for (const v of state.vehicles) {
    if (dist(p.x, p.y, v.x, v.y) < 90) {
      if (v.kind === 'boat' && !isWater(v.x, v.y)) continue;
      p.inVehicle = v.id;
      p.x = v.x; p.y = v.y;
      showBanner(v.name.toUpperCase(), v.kind === 'cart'
        ? 'W drive, A and D steer, S brake. E to hop out.'
        : 'W row, A and D steer. E to step ashore.', 2.6);
      audio.pop();
      return;
    }
  }
}

// ---- particles ---------------------------------------------------------------

function burst(x, y, color, count, speed = 130) {
  for (let i = 0; i < count; i++) {
    const a = rand() * Math.PI * 2;
    const v = speed * (0.3 + rand() * 0.9);
    state.particles.push({
      x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 40,
      life: 0.7 + rand() * 0.8, age: 0, color, size: 2.5 + rand() * 3.5, kind: 'spark',
    });
  }
}

function spawnAmbient(dt) {
  // Chimney smoke over the village, leaves in the forest, fireflies after dark.
  state.smokeTimer -= dt;
  if (state.smokeTimer <= 0) {
    state.smokeTimer = 0.16;
    const house = pick(state.world.houses);
    if (house) state.particles.push({
      x: house.x + 18, y: house.y - house.h - 26, vx: 9 + rand() * 8, vy: -26 - rand() * 12,
      life: 2.6, age: 0, color: 'rgba(240,238,232,0.5)', size: 6 + rand() * 7, kind: 'smoke',
    });
  }
  if (rand() < dt * 7) {
    const p = state.player;
    const x = p.x + (rand() - 0.5) * 1500;
    const y = p.y + (rand() - 0.5) * 1000;
    const night = isNight();
    state.particles.push({
      x, y, vx: (rand() - 0.5) * 36, vy: 14 + rand() * 22,
      life: 3.2, age: 0, size: night ? 2.6 : 3.4,
      color: night ? '#ffe98a' : pick(['#e8a13c', '#c96f2e', '#7fae4c']),
      kind: night ? 'firefly' : 'leaf',
    });
  }
}

function updateParticles(dt) {
  const list = state.particles;
  for (let i = list.length - 1; i >= 0; i--) {
    const pt = list[i];
    pt.age += dt;
    if (pt.age >= pt.life) { list.splice(i, 1); continue; }
    if (pt.kind === 'firefly') {
      pt.vx += Math.sin(state.t * 2.1 + pt.y * 0.05) * 22 * dt;
      pt.vy += Math.cos(state.t * 1.7 + pt.x * 0.05) * 18 * dt;
    }
    if (pt.kind === 'leaf') pt.vx += Math.sin(state.t * 3 + pt.y * 0.08) * 30 * dt;
    if (pt.kind === 'spark') pt.vy += 190 * dt;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
  }
  if (list.length > 520) list.splice(0, list.length - 520);
}

// ---- movement ----------------------------------------------------------------

function groundSpeedFactor(x, y) {
  if (isWater(x, y)) return 0.42; // swimming is slow going
  if (onRoad(x, y)) return 1.12; // the road rewards you
  const b = biomeAt(x, y);
  if (b === 'forest') return 0.78;
  if (b === 'desert' || b === 'snow') return 0.8;
  if (b === 'wheat') return 0.86;
  return 0.95;
}

function updatePlayer(dt) {
  const p = state.player;
  if (p.inVehicle) return updateVehicle(dt);
  const axis = input.axis();
  const wantSprint = input.down('ShiftLeft') || input.down('ShiftRight');
  p.sprinting = wantSprint && axis.mag > 0 && p.stamina > 0.02;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - dt * (p.hasBoots ? 0.16 : 0.3));
  else p.stamina = Math.min(1, p.stamina + dt * 0.22);

  const base = p.hasBoots ? 268 : 238;
  const speed = base * (p.sprinting ? 1.55 : 1) * groundSpeedFactor(p.x, p.y);
  const accel = 9; // weight: velocity chases the wish, it does not snap
  p.vx = lerp(p.vx, axis.x * speed, Math.min(1, accel * dt));
  p.vy = lerp(p.vy, axis.y * speed, Math.min(1, accel * dt));
  p.x = clamp(p.x + p.vx * dt, 40, WORLD.width - 40);
  p.y = clamp(p.y + p.vy * dt, 40, WORLD.height - 40);
  const vel = Math.hypot(p.vx, p.vy);
  p.moving = vel > 18;
  p.swimming = isWater(p.x, p.y);
  if (p.moving) {
    p.walkPhase += dt * (p.sprinting ? 13 : 9.5) * (vel / 240 + 0.4);
    if (Math.abs(p.vx) > 12) p.face = p.vx > 0 ? 1 : -1;
    p.stepTimer -= dt * (p.sprinting ? 1.5 : 1);
    if (p.stepTimer <= 0) {
      p.stepTimer = 0.34;
      audio.step(p.swimming);
      if (!p.swimming && rand() < 0.5) {
        state.particles.push({
          x: p.x + (rand() - 0.5) * 16, y: p.y + 4, vx: -p.vx * 0.12, vy: -12,
          life: 0.55, age: 0, color: 'rgba(214,196,160,0.55)', size: 4.5, kind: 'dust',
        });
      }
    }
  }
  p.invuln = Math.max(0, p.invuln - dt);
}

function updateVehicle(dt) {
  const p = state.player;
  const v = state.vehicles.find((x) => x.id === p.inVehicle);
  const throttle = (input.down('KeyW') || input.down('ArrowUp') ? 1 : 0)
    - (input.down('KeyS') || input.down('ArrowDown') ? 1 : 0);
  const steerInput = (input.down('KeyD') || input.down('ArrowRight') ? 1 : 0)
    - (input.down('KeyA') || input.down('ArrowLeft') ? 1 : 0);
  const road = v.kind === 'cart' ? onRoad(v.x, v.y) : true;
  const topSpeed = v.kind === 'cart' ? (road ? 560 : 300) : 330;
  const accel = v.kind === 'cart' ? 340 : 190;
  if (throttle > 0) v.speed = Math.min(topSpeed, v.speed + accel * dt);
  else if (throttle < 0) v.speed = Math.max(-150, v.speed - accel * 1.25 * dt);
  else v.speed = lerp(v.speed, 0, Math.min(1, dt * (road ? 0.55 : 1.5)));
  v.steer = lerp(v.steer, steerInput, Math.min(1, dt * 7));
  const grip = clamp(Math.abs(v.speed) / 240, 0, 1.15);
  v.angle += v.steer * 2.05 * grip * dt * (v.speed < 0 ? -1 : 1);
  const nx = v.x + Math.cos(v.angle) * v.speed * dt;
  const ny = v.y + Math.sin(v.angle) * v.speed * dt;
  // The cart stays out of deep water and the boat stays in it: route choice, enforced gently.
  if (v.kind === 'cart' && isWater(nx, ny)) { v.speed *= 0.35; }
  else if (v.kind === 'boat' && !isWater(nx, ny)) { v.speed *= 0.3; }
  else { v.x = clamp(nx, 40, WORLD.width - 40); v.y = clamp(ny, 40, WORLD.height - 40); }
  p.x = v.x; p.y = v.y;
  p.face = Math.cos(v.angle) >= 0 ? 1 : -1;
  p.moving = Math.abs(v.speed) > 20;
  p.walkPhase += dt * 4;
  if (v.kind === 'cart' && Math.abs(v.speed) > 240 && rand() < dt * 26) {
    state.particles.push({
      x: v.x - Math.cos(v.angle) * 34 + (rand() - 0.5) * 22,
      y: v.y - Math.sin(v.angle) * 34 + (rand() - 0.5) * 14,
      vx: -Math.cos(v.angle) * 60, vy: -24 - rand() * 20,
      life: 0.8, age: 0, color: road ? 'rgba(222,200,158,0.6)' : 'rgba(140,170,90,0.55)',
      size: 6 + rand() * 7, kind: 'dust',
    });
  }
  if (v.kind === 'boat' && Math.abs(v.speed) > 90 && rand() < dt * 18) {
    state.particles.push({
      x: v.x - Math.cos(v.angle) * 40, y: v.y - Math.sin(v.angle) * 40,
      vx: (rand() - 0.5) * 30, vy: (rand() - 0.5) * 16,
      life: 0.9, age: 0, color: 'rgba(230,248,255,0.75)', size: 5, kind: 'dust',
    });
  }
  audio.engine(Math.abs(v.speed) / 560, true);
}

// ---- living world --------------------------------------------------------------

function wanderToward(being, dt, speed, home, radius) {
  being.wait -= dt;
  if (being.wait <= 0) {
    being.tx = home[0] + (rand() - 0.5) * radius * 2;
    being.ty = home[1] + (rand() - 0.5) * radius * 2;
    being.wait = 2.5 + rand() * 4;
  }
  const dx = being.tx - being.x;
  const dy = being.ty - being.y;
  const d = Math.hypot(dx, dy);
  being.moving = d > 14;
  if (being.moving) {
    being.x += (dx / d) * speed * dt;
    being.y += (dy / d) * speed * dt;
    being.face = dx >= 0 ? 1 : -1;
    being.walkPhase = (being.walkPhase ?? 0) + dt * 8;
  }
}

function updateCreatures(dt) {
  for (const npc of state.npcs) wanderToward(npc, dt, 52, npc.home, npc.roam);
  for (const s of state.sheep) {
    wanderToward(s, dt, 26, [s.x, s.y], 0);
    if (s.wait <= 0) { s.tx = s.x + (rand() - 0.5) * 260; s.ty = s.y + (rand() - 0.5) * 180; s.wait = 3 + rand() * 5; }
    s.graze += dt;
  }
  for (const b of state.birds) {
    b.x += b.vx * dt;
    b.y += Math.sin(state.t * 0.9 + b.flap) * 16 * dt;
    b.flap += dt * 9;
    if (b.x > WORLD.width + 80) { b.x = -80; b.y = 160 + rand() * 1000; }
  }
  // Biscuit trots after you once found.
  if (state.cat.state === 'following') {
    const p = state.player;
    const d = dist(state.cat.x, state.cat.y, p.x, p.y);
    if (d > 64) {
      const sp = d > 320 ? 430 : 285;
      state.cat.x += ((p.x - state.cat.x) / d) * sp * dt;
      state.cat.y += ((p.y - state.cat.y) / d) * sp * dt;
    }
  }
  updateWolves(dt);
}

function updateWolves(dt) {
  const p = state.player;
  const night = isNight();
  // Wolves den in Pinewood and only hunt after dark. Lantern light holds them off.
  if (night && state.wolves.length < 3 && biomeAt(p.x, p.y) === 'forest' && rand() < dt * 0.25) {
    const a = rand() * Math.PI * 2;
    state.wolves.push({ x: p.x + Math.cos(a) * 520, y: p.y + Math.sin(a) * 380, face: 1, walkPhase: 0, hp: 1 });
  }
  if (!night) state.wolves.length = 0;
  for (const w of state.wolves) {
    const d = dist(w.x, w.y, p.x, p.y);
    const lanternReach = p.hasLantern ? 215 : 0;
    const speed = d > lanternReach ? 196 : -60; // they circle at the edge of the light
    if (d > 4) {
      w.x += ((p.x - w.x) / d) * speed * dt;
      w.y += ((p.y - w.y) / d) * speed * dt;
      w.face = p.x >= w.x ? 1 : -1;
      w.walkPhase += dt * 11;
    }
    if (d < 44 && p.invuln <= 0 && !p.inVehicle) {
      p.hp -= 1;
      p.invuln = 1.6;
      state.shake = 0.35;
      burst(p.x, p.y - 30, '#e5534b', 16);
      audio.thud();
      if (p.hp <= 0) {
        const shrine = LANDMARKS.find((l) => l.id === 'shrine');
        p.x = shrine.x; p.y = shrine.y + 90; p.hp = p.maxHp; p.vx = 0; p.vy = 0;
        state.wolves.length = 0;
        showBanner('THE SHRINE CATCHES YOU', 'You wake at the Sun Shrine, whole again. Keep to the lantern light.');
      } else {
        showBanner('WOLF BITE', `${p.hp} hearts left. Your lantern keeps them at bay, stand your ground.`, 2.2);
      }
    }
  }
}

// ---- quests in play -------------------------------------------------------------

function updateQuest(dt) {
  const p = state.player;
  const q = state.quest;
  // Star shards can be gathered any time; the quest just counts them.
  SHARD_SPOTS.forEach((s, i) => {
    if (!state.shardsTaken[i] && dist(p.x, p.y, s.x, s.y) < 52) {
      state.shardsTaken[i] = true;
      burst(s.x, s.y - 24, '#9be7ff', 24);
      audio.chime();
      const held = state.shardsTaken.filter(Boolean).length;
      if (q.idx === 2) {
        q.count = held;
        if (held >= 8) completeQuest(50, 60, 'Eight star shards sing in your pack.');
        else showBanner('STAR SHARD', `${held} of 8 gathered. They glow near landmarks and lonely places.`, 2.4);
      } else {
        showBanner('STAR SHARD', `${held} of 8 in your pack. Someone will want these.`, 2.4);
      }
      saveGame();
    }
  });
  // The race: gates in order, clock running.
  if (q.idx === 4 && q.stage === 1) {
    q.timer -= dt;
    const gate = objectiveFor(state);
    if (gate && dist(p.x, p.y, gate.x, gate.y) < 105) {
      q.checkpoint += 1;
      burst(gate.x, gate.y - 30, '#ffd34d', 22);
      audio.chime();
      if (q.checkpoint >= gate.total) {
        completeQuest(70, 70, `Road loop in ${Math.ceil(95 - q.timer)} seconds. Bram owes you.`);
      } else {
        showBanner(`CHECKPOINT ${q.checkpoint} OF ${gate.total}`, `${Math.ceil(q.timer)} seconds left. Keep to the road.`, 1.8);
      }
    } else if (q.timer <= 0) {
      q.stage = 0;
      q.checkpoint = 0;
      say('Bram the Carter', 'Out of time, but the loop is still there. Talk to me and run it again, cart this time.');
    }
  }
  // Discovery: walking near a landmark fills its pin and pays a little XP.
  for (const lm of LANDMARKS) {
    if (!state.discovered.includes(lm.id) && dist(p.x, p.y, lm.x, lm.y) < lm.discoverRadius) {
      state.discovered.push(lm.id);
      showBanner(`DISCOVERED: ${lm.name.toUpperCase()}`, lm.blurb);
      gainXp(18);
      audio.chime();
      saveGame();
    }
  }
  // Region name banner when crossing into somewhere new.
  const region = regionAt(p.x, p.y);
  if (region !== state.location) {
    state.location = region;
    state.locationUntil = state.t + 3;
  }
  // Refresh the dotted road route to the objective a few times a second.
  state.routeTimer -= dt;
  if (state.routeTimer <= 0) {
    state.routeTimer = 0.4;
    const obj = objectiveFor(state);
    state.route = obj ? routeBetween(p.x, p.y, obj.x, obj.y) : [];
  }
}

// ---- camera -----------------------------------------------------------------------

function updateCamera(dt) {
  const p = state.player;
  const v = p.inVehicle ? state.vehicles.find((x) => x.id === p.inVehicle) : null;
  const lookX = v ? Math.cos(v.angle) * clamp(Math.abs(v.speed) * 0.32, 0, 170) : p.vx * 0.34;
  const lookY = v ? Math.sin(v.angle) * clamp(Math.abs(v.speed) * 0.32, 0, 120) : p.vy * 0.34;
  const k = Math.min(1, dt * 4.2);
  state.cam.x = lerp(state.cam.x, p.x + lookX, k);
  state.cam.y = lerp(state.cam.y, p.y + lookY - 30, k);
  const viewW = canvas.width / state.cam.zoom;
  const viewH = canvas.height / state.cam.zoom;
  state.cam.x = viewW >= WORLD.width ? WORLD.width / 2 : clamp(state.cam.x, viewW / 2 - 160, WORLD.width - viewW / 2 + 160);
  state.cam.y = viewH >= WORLD.height ? WORLD.height / 2 : clamp(state.cam.y, viewH / 2 - 120, WORLD.height - viewH / 2 + 120);
  state.shake = Math.max(0, state.shake - dt);
}

// ---- one frame ----------------------------------------------------------------------

function handleKeys() {
  if (input.takePressed('Enter') || input.takePressed('Space')) {
    if (state.screen === 'title') { state.screen = 'play'; audio.unlock(); return; }
  }
  if (state.screen !== 'play') return;
  if (input.takePressed('KeyM') || input.takePressed('Tab')) state.mapOpen = !state.mapOpen;
  if (input.takePressed('KeyH')) state.helpOpen = !state.helpOpen;
  if (input.takePressed('KeyP') || input.takePressed('Escape')) {
    if (state.mapOpen) state.mapOpen = false;
    else if (state.helpOpen) state.helpOpen = false;
    else state.paused = !state.paused;
  }
  if (input.takePressed('KeyU')) {
    const muted = audio.toggleMute();
    showBanner(muted ? 'SOUND OFF' : 'SOUND ON', 'Press U to toggle sound.', 1.6);
  }
  if (input.takePressed('KeyR')) {
    const keepScreen = state.screen;
    state = freshState();
    state.screen = keepScreen;
    try { localStorage.removeItem(SAVE_KEY); } catch { /* fine */ }
    showBanner('A NEW MORNING', 'Progress reset. Mara has a parcel with your name on it.');
    return;
  }
  // Keyboard zoom for trackpads and anyone who prefers keys to the wheel.
  if (input.down('Equal') || input.down('NumpadAdd')) {
    state.cam.zoom = clamp(state.cam.zoom * 1.02, 0.5, 1.35);
  }
  if (input.down('Minus') || input.down('NumpadSubtract')) {
    state.cam.zoom = clamp(state.cam.zoom * 0.98, 0.5, 1.35);
  }
  if (state.paused || state.mapOpen || state.helpOpen) return;
  if (input.takePressed('Space')) { audio.unlock(); interact(); }
  if (input.takePressed('KeyE')) { audio.unlock(); toggleVehicle(); }
}

function step(dt) {
  state.t += dt;
  // A full day takes four minutes: dawn, noon, dusk, a starry stretch, dawn again.
  const before = state.timeOfDay;
  state.timeOfDay = (state.timeOfDay + dt / 240) % 1;
  if (state.timeOfDay < before) { state.day += 1; saveGame(); }
  if (state.screen === 'title') {
    // Slow drift over the village behind the title.
    state.cam.x = 1650 + Math.sin(state.t * 0.07) * 260;
    state.cam.y = 1180 + Math.cos(state.t * 0.05) * 90;
    state.cam.zoom = 0.66;
    updateCreatures(dt);
    spawnAmbient(dt);
    updateParticles(dt);
    return;
  }
  if (state.paused || state.mapOpen || state.helpOpen) return;
  updatePlayer(dt);
  updateCreatures(dt);
  updateQuest(dt);
  spawnAmbient(dt);
  updateParticles(dt);
  updateCamera(dt);
  // Gentle daytime birdsong, crickets implied by silence at night.
  state.chirpTimer -= dt;
  if (state.chirpTimer <= 0) {
    state.chirpTimer = 2.5 + rand() * 5;
    if (!isNight()) audio.chirp();
  }
  if (!state.player.inVehicle) audio.engine(0, false);
}

function draw() {
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  const shakeX = state.shake > 0 ? (rand() - 0.5) * 14 * state.shake : 0;
  const shakeY = state.shake > 0 ? (rand() - 0.5) * 10 * state.shake : 0;
  const view = { w, h, camX: state.cam.x + shakeX, camY: state.cam.y + shakeY, zoom: state.cam.zoom };
  drawWorld(ctx, state, view);
  if (state.screen === 'title') { drawTitle(ctx, state, view); return; }
  drawHud(ctx, state, view);
  if (state.dialogue && state.t < state.dialogue.until) drawDialogue(ctx, state, view);
  if (state.mapOpen) drawFullMap(ctx, state, view);
  if (state.helpOpen) drawHelp(ctx, state, view);
  if (state.paused) {
    ctx.fillStyle = 'rgba(10,14,24,0.55)';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#fff7e6';
    ctx.font = '800 44px Georgia, serif';
    ctx.textAlign = 'center';
    ctx.fillText('Paused', w / 2, h / 2);
    ctx.font = '600 19px system-ui, sans-serif';
    ctx.fillText('Press P to keep exploring', w / 2, h / 2 + 38);
  }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = Math.round(window.innerWidth * dpr);
  canvas.height = Math.round(window.innerHeight * dpr);
  canvas.style.width = `${window.innerWidth}px`;
  canvas.style.height = `${window.innerHeight}px`;
}
window.addEventListener('resize', resize);
resize();

canvas.addEventListener('pointerdown', () => {
  audio.unlock();
  if (state.screen === 'title') state.screen = 'play';
});
canvas.addEventListener('wheel', (event) => {
  event.preventDefault();
  state.cam.zoom = clamp(state.cam.zoom * (event.deltaY < 0 ? 1.09 : 0.92), 0.5, 1.35);
}, { passive: false });

// ---- staged screenshot scenes ---------------------------------------------------------
// Each scene sets a real game state (position, quest stage, time of day, banners) and
// lets the normal renderer paint it, so a screenshot is the game, not a mock-up.

function stageShot(name) {
  state.screen = 'play';
  state.t = 42;
  const p = state.player;
  state.discovered = ['village', 'windmill', 'harbor', 'lighthouse', 'castle'];
  if (name === 'map') {
    p.x = 1420; p.y = 1560; p.face = 1;
    state.discovered = LANDMARKS.map((l) => l.id);
    state.quest = { idx: 0, stage: 1, count: 0, timer: 0, checkpoint: 0 };
    state.timeOfDay = 0.3;
    state.cam = { x: 1660, y: 1300, zoom: 0.8 };
    state.mapOpen = true;
    state.route = routeBetween(p.x, p.y, 2950, 1930);
  } else if (name === 'drive') {
    const cart = state.vehicles[0];
    cart.x = 2275; cart.y = 845; cart.angle = -0.4; cart.speed = 485;
    p.inVehicle = 'cart'; p.x = cart.x; p.y = cart.y;
    state.quest = { idx: 4, stage: 1, count: 0, timer: 71, checkpoint: 3 };
    state.timeOfDay = 0.34;
    state.cam = { x: 2405, y: 805, zoom: 0.95 };
    state.location = 'Golden Wheatfields';
    state.locationUntil = state.t + 99;
    for (let i = 0; i < 40; i++) {
      state.particles.push({
        x: cart.x - Math.cos(cart.angle) * (42 + i * 11) + (rand() - 0.5) * 40,
        y: cart.y - Math.sin(cart.angle) * (42 + i * 11) + (rand() - 0.5) * 26,
        vx: 0, vy: -16, life: 2.8, age: i * 0.028,
        color: 'rgba(186,154,112,0.85)', size: 10 + rand() * 12, kind: 'dust',
      });
    }
    state.route = routeBetween(p.x, p.y, 2480, 760);
  } else if (name === 'night') {
    p.x = 2625; p.y = 2025; p.face = 1;
    const tomas = state.npcs.find((n) => n.id === 'tomas');
    tomas.x = 2745; tomas.y = 1995; tomas.home = [2745, 1995];
    state.quest = { idx: 1, stage: 0, count: 2, timer: 0, checkpoint: 0 };
    state.beaconsLit = [true, true, false];
    state.timeOfDay = 0.72;
    state.cam = { x: 2580, y: 1920, zoom: 0.85 };
    state.location = 'Lighthouse Point';
    state.locationUntil = state.t + 99;
    say('Tomas the Keeper', 'Two beacons lit, one to go. The light finds its way home, same as you.', 999);
    for (let i = 0; i < 34; i++) {
      state.particles.push({
        x: 2200 + rand() * 1100, y: 1560 + rand() * 620, vx: 0, vy: 0,
        life: 9, age: rand() * 3, color: '#ffe98a', size: 2.6, kind: 'firefly',
      });
    }
    state.route = routeBetween(p.x, p.y, BEACONS[2].x, BEACONS[2].y);
  } else {
    // hero: sunset, traveler in the open foreground with the village behind, so
    // the protagonist, quest tracker and goal arrow all read at thumbnail size.
    p.x = 1500; p.y = 1520; p.face = 1; p.moving = true; p.walkPhase = 2.2;
    p.level = 3; p.coins = 86;
    state.shardsTaken = SHARD_SPOTS.map((_, i) => i === 1 || i === 2);
    state.quest = { idx: 0, stage: 1, count: 0, timer: 0, checkpoint: 0 };
    state.timeOfDay = 0.5;
    state.cam = { x: 1560, y: 1400, zoom: 1.0 };
    state.location = 'Emberwick Village';
    state.locationUntil = state.t + 99;
    state.route = routeBetween(p.x, p.y, 2950, 1930);
    for (let i = 0; i < 22; i++) {
      state.particles.push({
        x: 900 + rand() * 1700, y: 650 + rand() * 950, vx: -18, vy: 16,
        life: 8, age: rand() * 4, color: pick(['#e8a13c', '#c96f2e', '#ffe9a8']),
        size: 3.6, kind: 'leaf',
      });
    }
  }
  // Settle NPCs and sheep somewhere lively, then paint twice for the camera.
  // Staged particles (dust, leaves, fireflies) are wound back to fresh so the
  // settle does not age them out of the frame before it is painted.
  for (let i = 0; i < 45; i++) { updateCreatures(1 / 30); updateParticles(1 / 30); }
  for (const pt of state.particles) pt.age = Math.min(pt.age, pt.life * 0.35);
  let painted = 0;
  const paint = () => {
    draw();
    painted += 1;
    if (painted < 3) requestAnimationFrame(paint);
    else window.__shotReady = true;
  };
  requestAnimationFrame(paint);
}

if (shotName) {
  stageShot(shotName);
} else {
  loadGame();
  state.cam.x = state.player.x;
  state.cam.y = state.player.y;
  let last = performance.now();
  let accumulator = 0;
  const STEP = 1 / 60;
  const frame = (now) => {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, 0.25);
    last = now;
    handleKeys();
    while (accumulator >= STEP) {
      step(STEP);
      accumulator -= STEP;
    }
    draw();
  };
  requestAnimationFrame(frame);
}
