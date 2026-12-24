// Saltmere Vale: the errand chain and the road router. This file answers two
// questions for the rest of the game: what is the player doing next (title,
// objective line, and where the beacon of light stands), and which roads get
// them there (shortest path over the road graph, drawn dotted on the maps).

import { ROAD_NODES, ROADS, BEACONS, SHARD_SPOTS, RACE_GATES, dist } from './config.js';

export const QUEST_COUNT = 6;

// One entry per quest. Stages are handled in main.js interact(); here we only
// describe what the tracker shows and where the marker points at each stage.
const QUESTS = [
  {
    title: 'A Parcel for the Light',
    giver: 'Mara the Baker, Emberwick',
    stages: [
      { text: 'Talk to Mara the Baker in Emberwick Village', x: 1580, y: 1280 },
      { text: "Deliver Mara's parcel to Tomas at the lighthouse", x: 2885, y: 1995 },
    ],
  },
  {
    title: 'Light the Three Beacons',
    giver: 'Tomas the Keeper',
    stages: [{ text: 'Light the beacons: Falls, Castle, Harbor', beacon: true }],
  },
  {
    title: 'Eight Fallen Stars',
    giver: 'Noor the Astronomer',
    stages: [{ text: 'Gather star shards near landmarks and lonely places', shard: true }],
  },
  {
    title: 'Biscuit Is Missing',
    giver: 'Pip, Emberwick',
    stages: [
      { text: 'Talk to Pip in Emberwick Village', x: 1730, y: 1190 },
      { text: 'Follow the paw prints into Pinewood and find Biscuit', x: 820, y: 860 },
      { text: 'Bring Biscuit home to Pip', x: 1730, y: 1190 },
    ],
  },
  {
    title: 'The Road Loop Race',
    giver: 'Bram the Carter',
    stages: [
      { text: 'Talk to Bram the Carter by the red cart', x: 1810, y: 1380 },
      { text: 'Race the loop through every checkpoint gate', race: true },
    ],
  },
  {
    title: 'A Trout for the Stars',
    giver: 'Sella the Fisher',
    stages: [
      { text: 'Talk to Sella at Harbor Market', x: 1905, y: 2010 },
      { text: 'Carry the silver trout to Noor at Star Observatory', x: 2845, y: 430 },
    ],
  },
];

/**
 * The current objective: { title, text, x, y, total? } or null when every quest
 * is done. Beacon and shard objectives point at the nearest unfinished one, so
 * the player chooses their own order across the vale.
 */
export function objectiveFor(state) {
  const q = state.quest;
  if (q.idx >= QUEST_COUNT) return null;
  const quest = QUESTS[q.idx];
  const stage = quest.stages[Math.min(q.stage, quest.stages.length - 1)];
  const p = state.player;
  if (stage.beacon) {
    let best = null;
    let bestD = Infinity;
    BEACONS.forEach((b, i) => {
      if (state.beaconsLit[i]) return;
      const d = dist(p.x, p.y, b.x, b.y);
      if (d < bestD) { bestD = d; best = b; }
    });
    if (!best) return null;
    return {
      title: quest.title,
      text: `Light the ${best.name} (${state.beaconsLit.filter(Boolean).length} of 3 lit). Press Space beside it.`,
      x: best.x, y: best.y,
    };
  }
  if (stage.shard) {
    let best = null;
    let bestD = Infinity;
    SHARD_SPOTS.forEach((s, i) => {
      if (state.shardsTaken[i]) return;
      const d = dist(p.x, p.y, s.x, s.y);
      if (d < bestD) { bestD = d; best = s; }
    });
    if (!best) return null;
    return {
      title: quest.title,
      text: `Gather star shards (${state.shardsTaken.filter(Boolean).length} of 8). The nearest glows this way.`,
      x: best.x, y: best.y,
    };
  }
  if (stage.race) {
    const gate = RACE_GATES[Math.min(q.checkpoint, RACE_GATES.length - 1)];
    return {
      title: quest.title,
      text: `Checkpoint ${q.checkpoint + 1} of ${RACE_GATES.length}: ${gate.label}. ${Math.max(0, Math.ceil(q.timer))} seconds left.`,
      x: gate.x, y: gate.y, total: RACE_GATES.length,
    };
  }
  return { title: quest.title, text: stage.text, x: stage.x, y: stage.y };
}

export function questGiver(state) {
  return state.quest.idx < QUEST_COUNT ? QUESTS[state.quest.idx].giver : '';
}

// ---- road routing -------------------------------------------------------------
// Dijkstra over the road graph. The route starts at the player, joins the nearest
// road node, follows roads, then leaves the graph for the objective. Drawn as a
// dotted line on the minimap and the parchment map.

const NODE_BY_ID = new Map(ROAD_NODES.map((n) => [n.id, n]));
const EDGES = new Map(ROAD_NODES.map((n) => [n.id, []]));
for (const road of ROADS) {
  for (let i = 0; i + 1 < road.length; i++) {
    const a = NODE_BY_ID.get(road[i]);
    const b = NODE_BY_ID.get(road[i + 1]);
    const w = dist(a.x, a.y, b.x, b.y);
    EDGES.get(a.id).push({ to: b.id, w });
    EDGES.get(b.id).push({ to: a.id, w });
  }
}

function nearestNode(x, y) {
  let best = ROAD_NODES[0];
  let bestD = Infinity;
  for (const n of ROAD_NODES) {
    const d = dist(x, y, n.x, n.y);
    if (d < bestD) { bestD = d; best = n; }
  }
  return best;
}

export function routeBetween(fromX, fromY, toX, toY) {
  const start = nearestNode(fromX, fromY);
  const goal = nearestNode(toX, toY);
  const cost = new Map([[start.id, 0]]);
  const cameFrom = new Map();
  const open = [start.id];
  while (open.length) {
    let pickI = 0;
    for (let i = 1; i < open.length; i++) {
      if ((cost.get(open[i]) ?? Infinity) < (cost.get(open[pickI]) ?? Infinity)) pickI = i;
    }
    const current = open.splice(pickI, 1)[0];
    if (current === goal.id) break;
    for (const edge of EDGES.get(current)) {
      const next = (cost.get(current) ?? Infinity) + edge.w;
      if (next < (cost.get(edge.to) ?? Infinity)) {
        cost.set(edge.to, next);
        cameFrom.set(edge.to, current);
        open.push(edge.to);
      }
    }
  }
  const ids = [goal.id];
  let cursor = goal.id;
  while (cursor !== start.id && cameFrom.has(cursor)) {
    cursor = cameFrom.get(cursor);
    ids.unshift(cursor);
  }
  const points = [{ x: fromX, y: fromY }];
  for (const id of ids) {
    const n = NODE_BY_ID.get(id);
    points.push({ x: n.x, y: n.y });
  }
  points.push({ x: toX, y: toY });
  return points;
}
