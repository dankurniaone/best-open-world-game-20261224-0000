// Saltmere Vale: the fixed facts of the world. Sizes, places, people, and the small
// maths helpers every other file shares. Nothing here changes while the game runs.

export const WORLD = { width: 3400, height: 2400 };

export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);

// The eight named places. x and y are the middle of each site; the renderer builds
// the structure there, the map pins it, and walking close discovers it.
export const LANDMARKS = [
  { id: 'village', name: 'Emberwick Village', x: 1650, y: 1250, discoverRadius: 330, blurb: 'Warm roofs, a borrowed cart, and every road in the vale starts here.' },
  { id: 'windmill', name: 'Windmill Hill', x: 900, y: 1000, discoverRadius: 300, blurb: 'The sails turn all day, grinding wheat from the golden fields.' },
  { id: 'pinewatch', name: 'Pinewatch Tower', x: 650, y: 540, discoverRadius: 280, blurb: 'A timber lookout over Pinewood. Wolves den below it after dark.' },
  { id: 'falls', name: 'Crystal Falls', x: 1650, y: 380, discoverRadius: 300, blurb: 'Cold water off the high rocks, loud enough to hear from the road.' },
  { id: 'castle', name: 'Castle Ruin', x: 2550, y: 620, discoverRadius: 320, blurb: 'Broken towers above the wheat. Star shards like old stone.' },
  { id: 'observatory', name: 'Star Observatory', x: 2870, y: 350, discoverRadius: 300, blurb: 'Noor charts the vale by night and trades in fish and gossip.' },
  { id: 'shrine', name: 'Sun Shrine', x: 2920, y: 1160, discoverRadius: 290, blurb: 'Desert pillars around a sun disc. Rest here and hearts refill.' },
  { id: 'harbor', name: 'Harbor Market', x: 1880, y: 2060, discoverRadius: 320, blurb: 'Fish stalls, gulls, and a skiff you can row out on the water.' },
  { id: 'lighthouse', name: 'Lighthouse Point', x: 2950, y: 1930, discoverRadius: 320, blurb: 'Tomas keeps the lamp. Its beam sweeps the whole south coast.' },
];

// Road graph nodes. Roads are drawn through these points and the dotted route on the
// map is the shortest path across them, so the map always agrees with the ground.
export const ROAD_NODES = [
  { id: 'village', x: 1650, y: 1330 },
  { id: 'westfork', x: 1240, y: 1210 },
  { id: 'windmill', x: 950, y: 1070 },
  { id: 'pinefoot', x: 760, y: 760 },
  { id: 'fallsroad', x: 1300, y: 560 },
  { id: 'falls', x: 1650, y: 500 },
  { id: 'eastfields', x: 2120, y: 900 },
  { id: 'castlefoot', x: 2480, y: 760 },
  { id: 'observatory', x: 2830, y: 470 },
  { id: 'desertgate', x: 2720, y: 1080 },
  { id: 'shrine', x: 2880, y: 1240 },
  { id: 'coastfork', x: 2620, y: 1680 },
  { id: 'lighthouse', x: 2900, y: 1980 },
  { id: 'harbor', x: 1920, y: 2050 },
  { id: 'southroad', x: 1720, y: 1720 },
  { id: 'lakebend', x: 1300, y: 1620 },
  { id: 'milllane', x: 1080, y: 1400 },
];

// Each road is a chain of node ids. Together they make a loop around the vale with
// spurs to the village, the harbor, and the shrine, so route choice is real:
// the loop is safe and fast, cutting across country is shorter and slower.
export const ROADS = [
  ['village', 'westfork', 'windmill', 'pinefoot', 'fallsroad', 'falls', 'eastfields', 'castlefoot', 'observatory'],
  ['castlefoot', 'desertgate', 'shrine', 'coastfork', 'lighthouse'],
  ['lighthouse', 'harbor', 'southroad', 'village'],
  ['village', 'eastfields'],
  ['village', 'southroad'],
  ['westfork', 'milllane', 'lakebend', 'southroad'],
  ['harbor', 'coastfork'],
];

// Three beacons for the second quest: falls overlook, castle hill, harbor pier.
export const BEACONS = [
  { name: 'Falls Beacon', x: 1480, y: 470 },
  { name: 'Castle Beacon', x: 2410, y: 540 },
  { name: 'Harbor Beacon', x: 2110, y: 2140 },
];

// Eight star shards, tucked near landmarks and lonely corners.
export const SHARD_SPOTS = [
  { x: 1510, y: 1460 }, // on the village road, the teaching shard
  { x: 860, y: 880 }, // below the windmill
  { x: 590, y: 430 }, // past Pinewatch
  { x: 1780, y: 300 }, // above the falls
  { x: 2620, y: 540 }, // inside the castle ruin
  { x: 3030, y: 1080 }, // deep in the red desert
  { x: 1120, y: 1960 }, // lake shore
  { x: 3060, y: 2070 }, // lighthouse rocks
];

// Race checkpoints: the full road loop, village out and back.
export const RACE_GATES = [
  { x: 1240, y: 1210, label: 'West Fork' },
  { x: 760, y: 760, label: 'Pinefoot' },
  { x: 1650, y: 500, label: 'Crystal Falls' },
  { x: 2480, y: 760, label: 'Castle Foot' },
  { x: 2880, y: 1240, label: 'Sun Shrine' },
  { x: 2900, y: 1980, label: 'Lighthouse' },
  { x: 1920, y: 2050, label: 'Harbor' },
  { x: 1650, y: 1330, label: 'Emberwick' },
];

// The people of the vale. Quest givers first, then the neighbors who make the
// village and harbor feel lived in. home is where they wander around.
export const NPC_DEFS = [
  { id: 'mara', name: 'Mara the Baker', home: [1580, 1280], roam: 90, coat: '#c94f4f', skin: '#f2c49b', hair: '#5a3a22',
    lines: ['Seed cakes, still warm. The road south smells of salt by the harbor.', 'Borrow the red cart whenever you like. Bram pretends to mind.'] },
  { id: 'tomas', name: 'Tomas the Keeper', home: [2885, 1995], roam: 70, coat: '#31517d', skin: '#e8b48c', hair: '#d8d8d8',
    lines: ['Lamp lit, sea calm, all well. That is a good night in my book.', 'Beacons first, then the dark has nowhere to hide.'] },
  { id: 'pip', name: 'Pip', home: [1730, 1190], roam: 110, coat: '#e8a13c', skin: '#f6cf9f', hair: '#2e2118',
    lines: ['Biscuit naps on the warm stones by the well. Usually.', 'I can see the windmill from my roof. It waves at me.'] },
  { id: 'bram', name: 'Bram the Carter', home: [1810, 1380], roam: 80, coat: '#5d7a3a', skin: '#d99e6f', hair: '#3a2a1a',
    lines: ['Roads are fast, grass is not. Remember that and the loop is yours.', 'That cart has outrun weather, wolves, and one wedding.'] },
  { id: 'sella', name: 'Sella the Fisher', home: [1905, 2010], roam: 95, coat: '#2e7d8c', skin: '#c98a5a', hair: '#1c1c22',
    lines: ['Silver trout run cold and quick. So do I, before dawn.', 'Row the skiff out past the pier. The lake side is quieter.'] },
  { id: 'noor', name: 'Noor the Astronomer', home: [2845, 430], roam: 65, coat: '#5b4a8a', skin: '#a96f45', hair: '#14141c',
    lines: ['From up here the vale at night looks like a map of itself.', 'Eight star shards fell years ago. They still hum near old stone.'] },
  { id: 'fen', name: 'Fen the Miller', home: [940, 1130], roam: 85, coat: '#8a6a45', skin: '#f2c49b', hair: '#6b6b6b',
    lines: ['Wind from the west means flour by Friday.', 'Mind the sails, traveler. They have opinions.'] },
  { id: 'wren', name: 'Wren the Shepherd', home: [1320, 1620], roam: 130, coat: '#7a9e4f', skin: '#e8b48c', hair: '#8a4a2a',
    lines: ['Sheep know the weather before the sky does.', 'Cut across the meadow if you like. The road is kinder on boots.'] },
  { id: 'oldcap', name: 'Old Cap', home: [1990, 2120], roam: 75, coat: '#7a4a3a', skin: '#d99e6f', hair: '#e8e8e8',
    lines: ['Swam to the lighthouse once. Once was plenty, the water is slow and cold.', 'Gulls steal chips. It is their whole profession.'] },
  { id: 'isa', name: 'Isa the Smith', home: [1560, 1140], roam: 70, coat: '#4a4a55', skin: '#f6cf9f', hair: '#b03a2e',
    lines: ['Sprint boots want a lit beacon or three before they trust you. Old saying.', 'Hear that ring? That is a horseshoe saying hello.'] },
];

export const FONT_DISPLAY = 'Georgia, "Times New Roman", serif';
export const FONT_UI = 'system-ui, -apple-system, "Segoe UI", sans-serif';
