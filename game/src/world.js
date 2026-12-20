// world.js — the seeded lagoon archipelago: coral atolls, a volcano island,
// a striped lighthouse, stilt villages, sailboats, palm clusters and the
// buoy-lined water runway. Pure data + terrain queries; drawing lives in render.js.

export const PALETTE = {
  deepSea: '#0a5e73', sea: '#0e8296', lagoon: '#17b6b2', shallow: '#5fe3cf',
  foam: '#eafff8', sand: '#ffe3a3', sandDark: '#f2c879', palm: '#159a5c',
  palmDark: '#0b6e42', coral: '#ff4b3e', coralDark: '#d92f26', cream: '#fff3d6',
  gold: '#ffb703', ink: '#07303c', glass: 'rgba(4,43,56,0.78)',
};

// Deterministic seeded RNG (mulberry32) so a seed always builds the same lagoon.
export function makeRng(seed) {
  let a = (seed >>> 0) || 1;
  return function rng() {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ISLAND_DEFS = [
  // x, z, radius, height, kind, name
  [0, 1040, 300, 150, 'volcano', 'Mt. Tern'],
  [-620, 420, 210, 26, 'atoll', 'Palm Atoll'],
  [640, 520, 230, 24, 'atoll', 'Coral Ring Isle'],
  [-980, 1080, 260, 34, 'green', 'Village Isle'],
  [1020, 1180, 250, 30, 'green', 'Gull Isle'],
  [-420, 1560, 220, 22, 'atoll', 'North Atoll'],
  [520, 1700, 240, 28, 'green', 'Postmaster Isle'],
  [0, 2150, 300, 40, 'green', 'Far Beacon Isle'],
  [-1250, 300, 200, 20, 'atoll', 'West Shoal'],
  [1280, 240, 210, 20, 'atoll', 'East Shoal'],
  [-760, -420, 230, 26, 'green', 'Home Isle'],
  [820, -520, 240, 24, 'atoll', 'South Atoll'],
  [60, -980, 280, 32, 'green', 'Harbour Isle'],
];

export function createArchipelago(seed = 7) {
  const rng = makeRng(seed * 7919 + 13);
  const islands = ISLAND_DEFS.map(([x, z, r, h, kind, name], i) => {
    const palms = [];
    const palmCount = kind === 'volcano' ? 26 : 34;
    for (let p = 0; p < palmCount; p++) {
      const ang = rng() * Math.PI * 2;
      const rad = (0.35 + rng() * 0.55) * r;
      palms.push({ dx: Math.cos(ang) * rad, dz: Math.sin(ang) * rad * 0.8, s: 0.7 + rng() * 0.7, lean: rng() * 0.5 - 0.25 });
    }
    const houses = [];
    if (kind === 'green' || i === 3 || i === 6) {
      for (let p = 0; p < 9; p++) {
        const ang = rng() * Math.PI * 2;
        const rad = (0.25 + rng() * 0.45) * r;
        houses.push({ dx: Math.cos(ang) * rad, dz: Math.sin(ang) * rad * 0.8, hue: Math.floor(rng() * 4) });
      }
    }
    return { x, z, r, h, kind, name, palms, houses, wobble: rng() * 10 };
  });

  const boats = [];
  for (let i = 0; i < 14; i++) {
    boats.push({
      x: (rng() - 0.5) * 2400, z: rng() * 2400 - 500,
      heading: rng() * Math.PI * 2, speed: 3 + rng() * 4,
      sail: ['#ffffff', '#ffd166', '#ff8fa3', '#a0e7e5'][i % 4],
    });
  }

  const gulls = [];
  for (let i = 0; i < 18; i++) {
    gulls.push({ x: (rng() - 0.5) * 1600, z: rng() * 2000 - 200, alt: 90 + rng() * 130, phase: rng() * 9, orbit: 40 + rng() * 90 });
  }

  return {
    seed,
    islands,
    boats,
    gulls,
    lighthouse: { x: 430, z: 760, h: 120 },
    // Water runway: a buoy-lined lane running north between two rows of buoys.
    runway: { x: 0, z0: 260, z1: 760, halfWidth: 58, heading: 0 },
    homeDock: { x: -760, z: -420 },
  };
}

// Terrain height under a point (0 = open water). Volcano cone is tallest.
export function terrainHeightAt(world, x, z) {
  let best = 0;
  for (const isl of world.islands) {
    const dx = x - isl.x, dz = (z - isl.z) / 0.82;
    const d = Math.hypot(dx, dz);
    if (d < isl.r) {
      const t = 1 - d / isl.r;
      const h = isl.kind === 'volcano' ? isl.h * Math.pow(t, 1.35) : isl.h * Math.pow(t, 2.2);
      if (h > best) best = h;
    }
  }
  const lh = world.lighthouse;
  if (Math.hypot(x - lh.x, z - lh.z) < 26) best = Math.max(best, lh.h);
  return best;
}

export function nearestIsland(world, x, z) {
  let best = null, bestD = Infinity;
  for (const isl of world.islands) {
    const d = Math.hypot(x - isl.x, z - isl.z);
    if (d < bestD) { bestD = d; best = isl; }
  }
  return { island: best, distance: bestD };
}
