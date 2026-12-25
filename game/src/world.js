// world.js — Embervale's geography: seeded terrain, six biomes, the Nine Roads,
// five settlements, five landmarks, and every tree, rock and herb placed by hand-tuned rules.

export const WORLD_W = 5200;
export const WORLD_H = 3800;

/** Deterministic RNG so every visit (and every screenshot) sees the same vale. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Smooth value noise built from a hashed lattice — hills, forests and shorelines. */
export function makeNoise(seed) {
  const hash = (x, y) => {
    let h = Math.sin(x * 127.1 + y * 311.7 + seed * 74.7) * 43758.5453;
    return h - Math.floor(h);
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  return function noise(x, y) {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
    const u = smooth(xf), v = smooth(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
}

const elevation = makeNoise(11);
const moisture = makeNoise(47);

/** The great lake in the south-west and the river that feeds it. */
export function waterAt(x, y) {
  const lake = ((x - 1150) / 780) ** 2 + ((y - 2950) / 560) ** 2;
  if (lake < 1) return 'lake';
  // River: a sine ribbon running from the northern snowmelt down to the lake.
  const riverX = 1500 + Math.sin(y / 420) * 260 + Math.sin(y / 137) * 60;
  if (y > 500 && y < 2750 && Math.abs(x - riverX) < 46) return 'river';
  return null;
}

/** Biome at a world point: snow north, desert east, forest west, meadow heart. */
export function biomeAt(x, y) {
  if (waterAt(x, y)) return 'water';
  const e = elevation(x / 620, y / 620);
  const m = moisture(x / 520, y / 520);
  if (y < 620 - e * 260) return 'snow';
  if (x > 3950 - e * 300 && y > 900) return 'desert';
  if (e > 0.85) return 'mountain';
  if (x < 1900 && m > 0.42) return 'forest';
  if (m > 0.66) return 'forest';
  if (y > 3050 && x > 2600) return 'savanna';
  return 'meadow';
}

export const BIOME_COLORS = {
  meadow:   ['#7ec850', '#7ac34c', '#82cc54', '#76bf49'],
  forest:   ['#4e9a45', '#4b9642', '#529e49', '#48903f'],
  snow:     ['#eef4fb', '#eaf1f9', '#f2f7fc', '#e6eff7'],
  desert:   ['#eec27a', '#eabd72', '#f1c982', '#e7b96d'],
  mountain: ['#9aa3ad', '#969fa9', '#9ea7b1', '#929ca6'],
  savanna:  ['#c9c25e', '#c5bd59', '#cdc664', '#c1b855'],
  water:    ['#2e7fc2', '#3185c8', '#2b7ab9', '#348acf'],
};

/** Settlements and landmarks — the places quests send you between. */
export const PLACES = [
  { id: 'emberwick', name: 'Emberwick Village', x: 2450, y: 2050, kind: 'village', houses: 9, hue: '#c65b3a' },
  { id: 'pinewatch', name: 'Pinewatch',         x: 1050, y: 1250, kind: 'village', houses: 6, hue: '#5b7a4a' },
  { id: 'lakehaven', name: 'Lakehaven Dock',    x: 2050, y: 2850, kind: 'dock',    houses: 5, hue: '#3a6ea5' },
  { id: 'sunspire',  name: 'Sunspire',          x: 4550, y: 1750, kind: 'town',    houses: 8, hue: '#d9a441' },
  { id: 'frostmere', name: 'Frostmere',         x: 3300, y: 480,  kind: 'village', houses: 6, hue: '#7fa8c9' },
  { id: 'lighthouse',name: 'Old Lighthouse',    x: 620,  y: 3350, kind: 'lighthouse', houses: 0, hue: '#e8e3d8' },
  { id: 'spire',     name: 'Crystal Spire',     x: 3650, y: 1050, kind: 'spire',   houses: 0, hue: '#9fd8ef' },
  { id: 'temple',    name: 'Sunken Temple',     x: 1150, y: 2950, kind: 'temple',  houses: 0, hue: '#c9b458' },
  { id: 'windmill',  name: 'Grainwind Mill',    x: 3050, y: 2650, kind: 'windmill',houses: 1, hue: '#b08954' },
  { id: 'dragon',    name: 'Dragonbones',       x: 4400, y: 3050, kind: 'bones',   houses: 0, hue: '#e6ddc8' },
];

/** The Nine Roads: waypoint polylines joining every settlement. */
export const ROADS = [
  [[2450,2050],[2050,1900],[1650,1600],[1300,1380],[1050,1250]],
  [[2450,2050],[2400,2400],[2250,2650],[2050,2850]],
  [[2450,2050],[2900,2000],[3400,1920],[4000,1850],[4550,1750]],
  [[2450,2050],[2750,1600],[3050,1100],[3300,480]],
  [[1050,1250],[900,1900],[760,2600],[620,3350]],
  [[2050,2850],[2550,2780],[3050,2650],[3750,2850],[4400,3050]],
  [[3300,480],[3550,780],[3650,1050],[4100,1450],[4550,1750]],
  [[3050,2650],[3300,2200],[3650,1750],[4000,1850]],
  [[1050,1250],[1700,900],[2500,650],[3300,480]],
];

/**
 * Bridges where the Nine Roads cross water. Decks are 150 wide — nearly five
 * times a traveller's width — so feet and hooves cross side by side, with
 * rails both sides and flat dirt approaches on each bank. The lighthouse
 * road runs as a long causeway across the lake shallows.
 * Points run bank to bank along the road; width is the full deck width.
 */
export const BRIDGES = [
  { id: 'pinewatch-bridge', name: 'Pinewatch Bridge', width: 150,
    points: [[1540, 1532], [1379, 1430], [1218, 1328]] },
  { id: 'frostmere-bridge', name: 'Frostmere Bridge', width: 150,
    points: [[1556, 947], [1737, 890], [1918, 833]] },
  { id: 'lighthouse-causeway', name: 'Lighthouse Causeway', width: 150,
    points: [[818, 2330], [760, 2600], [690, 2975], [620, 3350], [602, 3430]] },
];

function distToSegment(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}

export function roadDistance(x, y) {
  let best = Infinity;
  for (const road of ROADS)
    for (let i = 0; i < road.length - 1; i++)
      best = Math.min(best, distToSegment(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}

/** Distance to the nearest bridge centreline (Infinity-free, always a bridge). */
export function bridgeDistance(x, y) {
  let best = Infinity;
  for (const bridge of BRIDGES)
    for (let i = 0; i < bridge.points.length - 1; i++) {
      const a = bridge.points[i], b = bridge.points[i + 1];
      best = Math.min(best, distToSegment(x, y, a[0], a[1], b[0], b[1]));
    }
  return best;
}

/**
 * True when standing on a bridge deck. The walkable span is the deck minus a
 * rail margin on each side (140 of the 150 width), so travellers can walk
 * and ride across water here — and only here; open water still needs a boat.
 */
export function onBridge(x, y) {
  for (const bridge of BRIDGES)
    for (let i = 0; i < bridge.points.length - 1; i++) {
      const a = bridge.points[i], b = bridge.points[i + 1];
      if (distToSegment(x, y, a[0], a[1], b[0], b[1]) <= bridge.width / 2 - 5) return bridge;
    }
  return null;
}

/** Scatter trees, pines, cacti, rocks, flowers, herbs and crystals across the vale. */
export function scatterProps(seed = 20261225) {
  const rnd = mulberry32(seed);
  const props = [];
  const clearOfPlaces = (x, y) => PLACES.every(p => Math.hypot(p.x - x, p.y - y) > 190);
  for (let i = 0; i < 5200; i++) {
    const x = 60 + rnd() * (WORLD_W - 120), y = 60 + rnd() * (WORLD_H - 120);
    const b = biomeAt(x, y);
    if (b === 'water' || !clearOfPlaces(x, y) || roadDistance(x, y) < 52 || bridgeDistance(x, y) < 95) continue;
    const r = rnd();
    if (b === 'forest' && r < 0.82) props.push({ type: 'pine', x, y, s: 0.8 + rnd() * 0.7, v: rnd() });
    else if (b === 'meadow' && r < 0.30) props.push({ type: 'oak', x, y, s: 0.8 + rnd() * 0.8, v: rnd() });
    else if (b === 'meadow' && r < 0.55) props.push({ type: 'flowers', x, y, s: 0.7 + rnd() * 0.6, v: rnd() });
    else if (b === 'snow' && r < 0.5) props.push({ type: 'snowpine', x, y, s: 0.8 + rnd() * 0.7, v: rnd() });
    else if (b === 'desert' && r < 0.34) props.push({ type: 'cactus', x, y, s: 0.8 + rnd() * 0.7, v: rnd() });
    else if (b === 'desert' && r < 0.48) props.push({ type: 'dune', x, y, s: 1 + rnd() * 1.6, v: rnd() });
    else if (b === 'mountain' && r < 0.7) props.push({ type: 'rock', x, y, s: 0.9 + rnd() * 1.4, v: rnd() });
    else if (b === 'savanna' && r < 0.3) props.push({ type: 'acacia', x, y, s: 0.9 + rnd() * 0.7, v: rnd() });
    else if (r < 0.06) props.push({ type: 'rock', x, y, s: 0.6 + rnd(), v: rnd() });
  }
  // Moonherbs glow in the western forest — a quest asks for five.
  for (let i = 0; i < 26; i++) {
    const x = 500 + rnd() * 1300, y = 800 + rnd() * 1300;
    if (biomeAt(x, y) !== 'water' && bridgeDistance(x, y) > 95) props.push({ type: 'moonherb', x, y, s: 1, v: rnd(), taken: false });
  }
  // Ember crystals near the spire and the bones.
  for (const c of [[3650, 1050], [4400, 3050], [3300, 480]])
    for (let i = 0; i < 9; i++) {
      const x = c[0] + (rnd() - 0.5) * 700, y = c[1] + (rnd() - 0.5) * 700;
      if (biomeAt(x, y) !== 'water' && bridgeDistance(x, y) > 95) props.push({ type: 'crystal', x, y, s: 0.8 + rnd() * 0.8, v: rnd(), taken: false });
    }
  props.sort((a, b) => a.y - b.y);
  return props;
}

/** Houses ring each settlement, roofs tinted by the place's hue. */
export function buildHouses() {
  const rnd = mulberry32(777);
  const houses = [];
  for (const p of PLACES) {
    for (let i = 0; i < p.houses; i++) {
      const ang = (i / Math.max(1, p.houses)) * Math.PI * 2 + rnd() * 0.5;
      const rad = 95 + rnd() * 130;
      const hx = p.x + Math.cos(ang) * rad, hy = p.y + Math.sin(ang) * rad * 0.78;
      if (bridgeDistance(hx, hy) < 145) continue; // keep bridge approaches clear
      houses.push({
        x: hx, y: hy,
        w: 74 + rnd() * 46, h: 58 + rnd() * 34, hue: p.hue, v: rnd(), place: p.id,
      });
    }
  }
  return houses.sort((a, b) => a.y - b.y);
}
