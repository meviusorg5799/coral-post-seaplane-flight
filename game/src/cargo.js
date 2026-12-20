// cargo.js — mail-bundle drops: ballistic bundles with parachute drag and
// wind drift, splash scoring against target rafts, and the storm rescue raft.

export function createCargoTargets() {
  return [
    { x: -620, z: 420, label: 'PALM ATOLL', hit: false },
    { x: 640, z: 520, label: 'CORAL ISLE', hit: false },
    { x: -980, z: 1080, label: 'VILLAGE ISLE', hit: false },
    { x: 1020, z: 1180, label: 'GULL ISLE', hit: false },
    { x: 520, z: 1700, label: 'POSTMASTER ISLE', hit: false },
    { x: 0, z: 2150, label: 'FAR BEACON', hit: false },
  ];
}

export function createCargoSystem() {
  return { bundles: [], splashes: [], remaining: 9, dropped: 0, delivered: 0 };
}

export function dropBundle(cargo, plane) {
  if (cargo.remaining <= 0) return null;
  cargo.remaining -= 1;
  cargo.dropped += 1;
  const bundle = {
    x: plane.x, z: plane.z, alt: plane.alt - 3,
    vx: Math.sin(plane.heading) * plane.speed * 0.92,
    vz: Math.cos(plane.heading) * plane.speed * 0.92,
    vy: plane.vspeed - 2, chute: 0, landed: false, score: 0,
  };
  cargo.bundles.push(bundle);
  return bundle;
}

// Step falling bundles; returns splash events scored against the nearest raft.
export function stepBundles(cargo, targets, weather, dt) {
  const events = [];
  for (const b of cargo.bundles) {
    if (b.landed) continue;
    b.chute = Math.min(1, b.chute + dt * 1.6); // parachute blooms and slows the fall
    const drag = 0.25 + b.chute * 1.5;
    b.vx += (weather.gustX - b.vx) * Math.min(1, dt * drag * 0.5);
    b.vz += (weather.gustZ - b.vz) * Math.min(1, dt * drag * 0.5);
    b.vy += (-9.8 * (1 - b.chute * 0.5) - b.vy * 0.35) * dt; // ~14 m/s under canopy
    b.x += b.vx * dt; b.z += b.vz * dt; b.alt += b.vy * dt;
    if (b.alt <= 0) {
      b.alt = 0; b.landed = true;
      let best = null, bestD = Infinity;
      for (const t of targets) {
        const d = Math.hypot(b.x - t.x, b.z - t.z);
        if (d < bestD) { bestD = d; best = t; }
      }
      // Bullseye raft is 34 m across; a near splash still earns partial credit.
      b.score = bestD < 34 ? 1000 : bestD < 80 ? 550 : bestD < 150 ? 220 : 40;
      if (bestD < 80 && best && !best.hit) { best.hit = true; cargo.delivered += 1; }
      cargo.splashes.push({ x: b.x, z: b.z, age: 0, score: b.score });
      events.push({ type: 'splash', score: b.score, distance: bestD, target: best });
    }
  }
  for (const s of cargo.splashes) s.age += dt;
  cargo.splashes = cargo.splashes.filter((s) => s.age < 4);
  return events;
}

export function createRescueRaft() {
  return { x: 760, z: 1560, alt: 0, label: 'RESCUE RAFT', reached: false };
}
