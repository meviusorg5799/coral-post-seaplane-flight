// rings.js — the Mail Circuit: ten coral mail rings strung over the islands,
// flown in order. Centre hits build a combo; the next ring is always lit and
// carries a mail-flag banner so the route reads from far away.

export function createMailCircuit(world) {
  const spots = [
    [0, 60, 120], [-360, 330, 105], [-640, 700, 130], [-260, 1010, 165],
    [240, 1120, 150], [660, 860, 120], [720, 430, 105], [330, 120, 95],
    [-120, 520, 190], [0, 1500, 170],
  ];
  return spots.map(([x, z, alt], i) => ({
    x, z, alt, radius: 42, index: i, passed: false, centre: 0,
    label: `MAIL ${i + 1}`,
  }));
}

// Returns a score event when the plane threads the active ring, else null.
// A pass is a 3-D proximity check softened by approach: near-centre = combo.
export function checkRingPass(rings, activeIndex, plane) {
  const ring = rings[activeIndex];
  if (!ring || ring.passed) return null;
  const dx = plane.x - ring.x, dz = plane.z - ring.z, dy = plane.alt - ring.alt;
  const dist = Math.hypot(dx, dz, dy);
  if (dist > ring.radius) return null;
  ring.passed = true;
  const centreQuality = Math.max(0, 1 - dist / ring.radius); // 1 = dead centre
  ring.centre = centreQuality;
  const points = Math.round(300 + centreQuality * 700);
  return { type: 'ring', index: activeIndex, centreQuality, points, ring };
}

export function nextRing(rings) {
  return rings.find((r) => !r.passed) || null;
}

// Bearing + range to a target, for the HUD guide arrow and minimap.
export function guideTo(plane, target) {
  const dx = target.x - plane.x, dz = target.z - plane.z;
  const range = Math.hypot(dx, dz);
  let rel = Math.atan2(dx, dz) - plane.heading;
  while (rel > Math.PI) rel -= Math.PI * 2;
  while (rel < -Math.PI) rel += Math.PI * 2;
  return { range, relBearing: rel, altDiff: (target.alt ?? plane.alt) - plane.alt };
}
