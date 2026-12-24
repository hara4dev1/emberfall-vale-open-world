// world.js — the vale itself: landmarks, the road network, terrain and everything scattered on it.
export const WORLD = { size: 2600, shoreX: 300 };

export const LANDMARKS = [
  { id: "village", name: "Bramblewick", x: 1300, y: 1980, kind: "village" },
  { id: "lighthouse", name: "Gullspire Light", x: 430, y: 1050, kind: "lighthouse" },
  { id: "windmill", name: "Ternwind Mill", x: 1120, y: 620, kind: "windmill" },
  { id: "castle", name: "Emberkeep Ruin", x: 2080, y: 560, kind: "castle" },
  { id: "stones", name: "The Nine Sisters", x: 1820, y: 1250, kind: "stones" },
  { id: "harbor", name: "Mothwing Harbor", x: 1560, y: 2240, kind: "harbor" },
  { id: "peak", name: "Cinderpeak", x: 620, y: 330, kind: "peak" },
  { id: "grove", name: "Sunpetal Grove", x: 760, y: 1580, kind: "grove" },
];
export const place = (id) => LANDMARKS.find((l) => l.id === id);

// Roads join every landmark, so choosing a route is always a real choice:
// the coast road is flat and fast, the forest cut is shorter but rough.
export const ROADS = [
  [[1300, 2050], [1180, 1750], [980, 1500], [760, 1320], [560, 1180], [450, 1080]],
  [[760, 1320], [820, 1020], [950, 800], [1120, 650]],
  [[1120, 650], [1450, 600], [1780, 580], [2050, 570]],
  [[1300, 1980], [1520, 1680], [1700, 1420], [1820, 1280]],
  [[1820, 1250], [1980, 920], [2080, 620]],
  [[1300, 2050], [1420, 2180], [1540, 2230]],
  [[1300, 1980], [1080, 1650], [900, 1250], [980, 900], [1120, 650]],
  [[450, 1080], [500, 720], [600, 420]],
];

function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(px - (ax + dx * t), py - (ay + dy * t));
}
export function roadDistance(x, y) {
  let best = 1e9;
  for (const road of ROADS)
    for (let i = 0; i + 1 < road.length; i++)
      best = Math.min(best, segDist(x, y, road[i][0], road[i][1], road[i + 1][0], road[i + 1][1]));
  return best;
}

// The lake in the south-east and the sea along the west shore.
export const LAKE = { x: 1980, y: 2080, rx: 430, ry: 300 };
export function terrainAt(x, y) {
  if (x < WORLD.shoreX - 40 + Math.sin(y / 260) * 55) return "sea";
  if (x < WORLD.shoreX + 60 + Math.sin(y / 260) * 55) return "sand";
  const lakeD = ((x - LAKE.x) / LAKE.rx) ** 2 + ((y - LAKE.y) / LAKE.ry) ** 2;
  if (lakeD < 1) return "lake";
  if (lakeD < 1.25) return "sand";
  if (roadDistance(x, y) < 34) return "road";
  const groveD = Math.hypot(x - 760, y - 1580);
  if (groveD < 300) return "meadow";
  const forest = Math.sin(x / 340) * Math.cos(y / 300) + Math.sin((x + y) / 520);
  if (forest > 0.85 && x > 600) return "forest floor";
  if (y < 520 && x < 1100) return "highland";
  return "grass";
}
export const isWater = (x, y) => ["sea", "lake"].includes(terrainAt(x, y));

// Deterministic scatter, so the vale is the same vale on every visit.
function seeded(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}
const rand = seeded(20261224);

export const TREES = [], ROCKS = [], FLOWERS = [], HOUSES = [], THORNS = [];
for (let i = 0; i < 900 && TREES.length < 420; i++) {
  const x = 340 + rand() * 2180, y = 120 + rand() * 2360;
  const t = terrainAt(x, y);
  if (t === "grass" || t === "forest floor" || t === "meadow")
    if (roadDistance(x, y) > 70 && LANDMARKS.every((l) => Math.hypot(x - l.x, y - l.y) > 150))
      TREES.push({ x, y, s: 0.75 + rand() * 0.8, hue: rand() });
}
for (let i = 0; i < 160; i++) {
  const x = 320 + rand() * 2220, y = 100 + rand() * 2400;
  if (!isWater(x, y) && roadDistance(x, y) > 55) ROCKS.push({ x, y, s: 0.5 + rand() * 1.1 });
}
for (let i = 0; i < 260; i++) {
  const nearGrove = i < 150;
  const x = nearGrove ? 760 + (rand() - 0.5) * 560 : 380 + rand() * 2100;
  const y = nearGrove ? 1580 + (rand() - 0.5) * 560 : 160 + rand() * 2300;
  if (!isWater(x, y)) FLOWERS.push({ x, y, hue: rand() });
}
// Bramblewick's cottages ring the market green; a few farmsteads dot the roads.
for (let i = 0; i < 9; i++) {
  const a = (i / 9) * Math.PI * 2 + 0.3;
  if (Math.sin(a) > 0.75) continue; // leave the south road into the village open
  HOUSES.push({ x: 1300 + Math.cos(a) * 165, y: 1980 + Math.sin(a) * 150, rot: a, hue: rand() });
}
HOUSES.push({ x: 980, y: 1430, rot: 0.4, hue: 0.2 }, { x: 1620, y: 1560, rot: -0.3, hue: 0.7 },
  { x: 700, y: 900, rot: 0.9, hue: 0.45 }, { x: 1900, y: 900, rot: 0.1, hue: 0.9 });
// Ember-thorn patches sting careless walkers; the road avoids them, shortcuts may not.
for (let i = 0; i < 26; i++) {
  const x = 500 + rand() * 1950, y = 300 + rand() * 2050;
  if (!isWater(x, y) && roadDistance(x, y) > 90) THORNS.push({ x, y, r: 42 + rand() * 30 });
}

// Sunpetals glow along the roads and in the grove; coins reward detours.
export const PETALS = [], COINS = [];
for (const road of ROADS)
  for (let i = 0; i + 1 < road.length; i++)
    for (let t = 0.25; t < 1; t += 0.5)
      if (PETALS.length < 24)
        PETALS.push({ x: road[i][0] + (road[i + 1][0] - road[i][0]) * t + 26,
                      y: road[i][1] + (road[i + 1][1] - road[i][1]) * t, taken: false });
for (let i = 0; i < 6; i++)
  PETALS.push({ x: 760 + Math.cos(i * 1.05) * 130, y: 1580 + Math.sin(i * 1.05) * 130, taken: false });
for (const l of LANDMARKS) COINS.push({ x: l.x + 70, y: l.y + 55, taken: false });
for (let i = 0; i < 12; i++) {
  const x = 450 + rand() * 2000, y = 250 + rand() * 2150;
  if (!isWater(x, y)) COINS.push({ x, y, taken: false });
}

export const CART_HOME = { x: 1395, y: 2065 };
export const SPAWN = { x: 1300, y: 2225, yaw: 0 }; // south of Bramblewick, facing the village
