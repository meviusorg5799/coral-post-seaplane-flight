// render.js — the pseudo-3D lagoon renderer: gradient sky and sun, layered
// clouds, sparkling sea, projected atolls / volcano / lighthouse / villages /
// sailboats, mail rings, cargo rafts, the buoy water runway, gulls, rain,
// particles, and the title / win / fail / pause overlays. Chase camera with
// lag and speed FOV kick; cockpit view swaps the hero plane for the nose.

import { PALETTE } from './world.js';
import { drawSeaplane, drawSpray, drawCockpit, roundedRect } from './seaplane.js';
import { drawHUD, glassPanel } from './hud.js';
import { MODES } from './modes.js';
import { DIFFICULTIES } from './weather.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// Project a world point into chase-camera screen space. Null when behind.
export function makeProjector(game, w, h) {
  const { plane } = game;
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  const rx = Math.cos(plane.heading), rz = -Math.sin(plane.heading);
  const focal = h * 1.12 * (1 + Math.max(0, plane.speed - 55) * 0.0016);
  const horizon = h * 0.435 + plane.pitch * h * 0.34 + game.camLagY;
  const cx = w / 2 + game.camLagX;
  return function project(x, z, alt = 0) {
    const dx = x - plane.x, dz = z - plane.z;
    const d = dx * fx + dz * fz;
    if (d < 14) return null;
    const side = dx * rx + dz * rz;
    return {
      x: cx + (side / d) * focal,
      y: horizon - ((alt - plane.alt) / d) * focal,
      scale: focal / d,
      d,
    };
  };
}

function drawSky(ctx, w, h, game) {
  const storm = game.weather.storm;
  const horizon = h * 0.435 + game.plane.pitch * h * 0.34 + game.camLagY;
  const sky = ctx.createLinearGradient(0, 0, 0, Math.max(60, horizon));
  if (storm) {
    sky.addColorStop(0, '#2c4453'); sky.addColorStop(0.6, '#4a6a78'); sky.addColorStop(1, '#7d9aa3');
  } else {
    sky.addColorStop(0, '#1d9fd1'); sky.addColorStop(0.45, '#57c8e8');
    sky.addColorStop(0.8, '#aee9f2'); sky.addColorStop(1, '#ffe9b8');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, Math.max(0, horizon + 2));
  // Golden morning sun with halo (veiled in the storm).
  const sunX = w * 0.235, sunY = h * 0.13;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, storm ? 'rgba(255,240,200,0.35)' : 'rgba(255,214,110,0.95)');
  halo.addColorStop(0.25, 'rgba(255,183,3,0.45)');
  halo.addColorStop(1, 'rgba(255,183,3,0)');
  ctx.fillStyle = halo;
  ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
  ctx.fillStyle = storm ? '#e8e2cc' : '#fff3c4';
  ctx.beginPath(); ctx.arc(sunX, sunY, 40, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffd166';
  ctx.beginPath(); ctx.arc(sunX, sunY, 31, 0, Math.PI * 2); ctx.fill();
  // Layered parallax clouds drifting against heading.
  for (let i = 0; i < 16; i++) {
    const layer = i % 3;
    const speed = 0.25 + layer * 0.3;
    let x = ((i * 397 - game.plane.heading * 620 * speed - game.t * (4 + layer * 3)) % (w + 460));
    if (x < -230) x += w + 460;
    x -= 230;
    const y = 34 + ((i * 53) % 170) + layer * 26 + game.plane.pitch * 90;
    const s = (0.55 + layer * 0.42) * (0.8 + ((i * 29) % 40) / 60);
    ctx.fillStyle = storm
      ? `rgba(52,72,84,${0.55 + layer * 0.14})`
      : `rgba(255,255,255,${0.55 + layer * 0.16})`;
    for (const [ox, oy, r] of [[0, 0, 46], [42, 6, 36], [-44, 8, 34], [14, -16, 34], [-16, -12, 30]]) {
      ctx.beginPath();
      ctx.ellipse(x + ox * s, y + oy * s, r * s, r * 0.52 * s, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    if (!storm) {
      ctx.fillStyle = 'rgba(255,214,150,0.5)';
      ctx.beginPath(); ctx.ellipse(x, y + 16 * s, 58 * s, 13 * s, 0, 0, Math.PI * 2); ctx.fill();
    }
  }
  return horizon;
}

function drawSea(ctx, w, h, game, horizon, project) {
  const storm = game.weather.storm;
  const sea = ctx.createLinearGradient(0, horizon, 0, h);
  if (storm) {
    sea.addColorStop(0, '#39697a'); sea.addColorStop(0.4, '#1d5568'); sea.addColorStop(1, '#0d3d4f');
  } else {
    sea.addColorStop(0, '#63d8d2'); sea.addColorStop(0.25, '#17b6b2');
    sea.addColorStop(0.65, '#0e8296'); sea.addColorStop(1, '#0a5e73');
  }
  ctx.fillStyle = sea;
  ctx.fillRect(0, Math.max(0, horizon), w, h - Math.max(0, horizon));
  // Sun glitter path.
  if (!storm) {
    const gx = w * 0.235;
    const glitter = ctx.createLinearGradient(0, horizon, 0, h);
    glitter.addColorStop(0, 'rgba(255,214,110,0.32)');
    glitter.addColorStop(1, 'rgba(255,214,110,0)');
    ctx.fillStyle = glitter;
    ctx.beginPath();
    ctx.moveTo(gx - 18, horizon); ctx.lineTo(gx + 18, horizon);
    ctx.lineTo(gx + 130, h); ctx.lineTo(gx - 130, h);
    ctx.closePath(); ctx.fill();
  }
  // Projected sparkle grid on the water: deterministic world-anchored dashes.
  const { plane } = game;
  const step = 95;
  const x0 = Math.floor((plane.x - 1700) / step) * step;
  const z0 = Math.floor((plane.z - 300) / step) * step;
  ctx.lineCap = 'round';
  for (let gx = x0; gx < plane.x + 1700; gx += step) {
    for (let gz = z0; gz < plane.z + 2100; gz += step) {
      const jx = gx + ((gx * 31 + gz * 17) % 53);
      const jz = gz + ((gx * 13 + gz * 41) % 47);
      const p = project(jx, jz, 0);
      if (!p || p.d > 2100 || p.x < -60 || p.x > w + 60 || p.y < horizon || p.y > h + 30) continue;
      const twinkle = 0.5 + 0.5 * Math.sin(game.t * 2.6 + gx * 0.11 + gz * 0.07);
      const len = clamp(p.scale * 16, 2, 42);
      ctx.strokeStyle = `rgba(234,255,248,${(0.14 + twinkle * 0.4) * clamp(900 / p.d, 0.25, 1)})`;
      ctx.lineWidth = clamp(p.scale * 2.4, 1, 4.5);
      ctx.beginPath(); ctx.moveTo(p.x - len / 2, p.y); ctx.lineTo(p.x + len / 2, p.y); ctx.stroke();
    }
  }
  // Foam wave bands rolling under the plane.
  for (let i = 0; i < 7; i++) {
    const k = ((i / 7) + (plane.distance % 130) / 130 / 7) % 1;
    const y = horizon + Math.pow(k, 2.1) * (h - horizon) * 1.05;
    ctx.strokeStyle = `rgba(234,255,248,${0.05 + k * 0.13})`;
    ctx.lineWidth = 2 + k * 7;
    ctx.beginPath();
    for (let x = 0; x <= w; x += 64) {
      const yy = y + Math.sin(x * 0.012 + i * 2.4 + game.t * 1.3) * (2 + k * 6);
      if (x === 0) ctx.moveTo(x, yy); else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
}

function drawIsland(ctx, isl, project, game) {
  const p = project(isl.x, isl.z, 0);
  if (!p || p.d > 3200) return;
  const rx = isl.r * p.scale;
  if (rx < 4 || p.x + rx < -80 || p.x - rx > 1400) return;
  const ry = rx * 0.3;
  // Turquoise shallows halo, white foam rim, sand ring.
  ctx.fillStyle = 'rgba(95,227,207,0.55)';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx * 1.22, ry * 1.3, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.foam;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx * 1.05, ry * 1.08, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.sandDark;
  ctx.beginPath(); ctx.ellipse(p.x, p.y + ry * 0.12, rx * 0.9, ry * 0.82, 0, 0, Math.PI * 2); ctx.fill();

  if (isl.kind === 'volcano') {
    const peakY = p.y - isl.h * p.scale;
    const cone = ctx.createLinearGradient(p.x - rx * 0.7, 0, p.x + rx * 0.7, 0);
    cone.addColorStop(0, '#5d7a4a'); cone.addColorStop(0.5, '#86a860'); cone.addColorStop(1, '#4a6a3e');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(p.x - rx * 0.78, p.y + ry * 0.2);
    ctx.quadraticCurveTo(p.x - rx * 0.3, peakY + (p.y - peakY) * 0.35, p.x - rx * 0.1, peakY);
    ctx.lineTo(p.x + rx * 0.12, peakY);
    ctx.quadraticCurveTo(p.x + rx * 0.34, peakY + (p.y - peakY) * 0.35, p.x + rx * 0.78, p.y + ry * 0.2);
    ctx.quadraticCurveTo(p.x, p.y + ry * 0.55, p.x - rx * 0.78, p.y + ry * 0.2);
    ctx.closePath(); ctx.fill();
    // Rocky crater + drifting smoke puffs.
    ctx.fillStyle = '#6b4a3a';
    ctx.beginPath(); ctx.ellipse(p.x, peakY, rx * 0.13, Math.max(3, ry * 0.14), 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff7a3c';
    ctx.beginPath(); ctx.ellipse(p.x, peakY, rx * 0.07, Math.max(2, ry * 0.08), 0, 0, Math.PI * 2); ctx.fill();
    for (let i = 0; i < 5; i++) {
      const k = ((game.t * 0.14 + i / 5) % 1);
      ctx.fillStyle = `rgba(255,255,255,${0.65 * (1 - k)})`;
      ctx.beginPath();
      ctx.ellipse(p.x + k * rx * 0.5, peakY - 8 - k * ry * 1.5, (8 + k * 30) * p.scale * 2.2, (5 + k * 16) * p.scale * 2.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    // Green interior (atolls keep a lagoon pool in the middle).
    ctx.fillStyle = isl.kind === 'atoll' ? '#1fbf8f' : '#25a85e';
    ctx.beginPath(); ctx.ellipse(p.x, p.y - ry * 0.08, rx * 0.8, ry * 0.74, 0, 0, Math.PI * 2); ctx.fill();
    if (isl.kind === 'atoll') {
      ctx.fillStyle = '#37d5c8';
      ctx.beginPath(); ctx.ellipse(p.x, p.y - ry * 0.05, rx * 0.46, ry * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(234,255,248,0.8)';
      ctx.beginPath(); ctx.ellipse(p.x - rx * 0.12, p.y - ry * 0.14, rx * 0.2, ry * 0.14, -0.3, 0, Math.PI * 2); ctx.fill();
    }
  }

  // Stilt village houses with coloured roofs.
  const roofColors = [PALETTE.coral, PALETTE.gold, '#2a9d8f', '#ff8fa3'];
  for (const house of isl.houses) {
    const hp = project(isl.x + house.dx, isl.z + house.dz, isl.h * 0.35);
    if (!hp) continue;
    const s = clamp(hp.scale * 26, 2, 46);
    if (s < 4) continue;
    ctx.fillStyle = '#fff3d6';
    ctx.fillRect(hp.x - s * 0.5, hp.y - s * 0.55, s, s * 0.6);
    ctx.fillStyle = roofColors[house.hue];
    ctx.beginPath();
    ctx.moveTo(hp.x - s * 0.66, hp.y - s * 0.55);
    ctx.lineTo(hp.x, hp.y - s * 1.05);
    ctx.lineTo(hp.x + s * 0.66, hp.y - s * 0.55);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#07303c';
    ctx.fillRect(hp.x - s * 0.12, hp.y - s * 0.34, s * 0.24, s * 0.34);
  }

  // Palm clusters: curved trunks with frond fans.
  if (rx > 26) {
    for (const palm of isl.palms) {
      const pp = project(isl.x + palm.dx, isl.z + palm.dz, isl.h * 0.3);
      if (!pp) continue;
      const s = clamp(pp.scale * 30 * palm.s, 3, 64);
      if (s < 5) continue;
      const topX = pp.x + palm.lean * s, topY = pp.y - s;
      ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = Math.max(1.5, s * 0.09); ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(pp.x, pp.y);
      ctx.quadraticCurveTo(pp.x + palm.lean * s * 0.4, pp.y - s * 0.6, topX, topY);
      ctx.stroke();
      ctx.strokeStyle = PALETTE.palm; ctx.lineWidth = Math.max(1.5, s * 0.1);
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2 + palm.lean * 3;
        ctx.beginPath();
        ctx.moveTo(topX, topY);
        ctx.quadraticCurveTo(
          topX + Math.cos(a) * s * 0.55, topY + Math.sin(a) * s * 0.22 - s * 0.22,
          topX + Math.cos(a) * s * 0.85, topY + Math.sin(a) * s * 0.3 + s * 0.14);
        ctx.stroke();
      }
      ctx.fillStyle = '#6b4a2a';
      ctx.beginPath(); ctx.arc(topX, topY + 2, Math.max(1.5, s * 0.09), 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawLighthouse(ctx, world, project, t) {
  const lh = world.lighthouse;
  const base = project(lh.x, lh.z, 0);
  if (!base || base.d > 3000) return;
  const top = project(lh.x, lh.z, lh.h);
  if (!top) return;
  const wHalf = clamp(base.scale * 17, 3, 60);
  // Rocky islet.
  ctx.fillStyle = PALETTE.sand;
  ctx.beginPath(); ctx.ellipse(base.x, base.y, wHalf * 2.6, wHalf * 0.8, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#25a85e';
  ctx.beginPath(); ctx.ellipse(base.x, base.y - wHalf * 0.16, wHalf * 2.1, wHalf * 0.6, 0, 0, Math.PI * 2); ctx.fill();
  // Rotating beam.
  const beamA = Math.sin(t * 0.7) * 0.9;
  ctx.fillStyle = 'rgba(255,233,160,0.28)';
  ctx.beginPath();
  ctx.moveTo(top.x, top.y);
  ctx.lineTo(top.x + Math.cos(beamA) * wHalf * 16, top.y + Math.sin(beamA) * wHalf * 5 - wHalf * 1.6);
  ctx.lineTo(top.x + Math.cos(beamA) * wHalf * 16, top.y + Math.sin(beamA) * wHalf * 5 + wHalf * 1.6);
  ctx.closePath(); ctx.fill();
  // Striped tapered tower.
  const stripes = 5;
  for (let i = 0; i < stripes; i++) {
    const k0 = i / stripes, k1 = (i + 1) / stripes;
    const y0 = base.y + (top.y - base.y) * k0;
    const y1 = base.y + (top.y - base.y) * k1;
    const hw0 = wHalf * (1 - k0 * 0.45), hw1 = wHalf * (1 - k1 * 0.45);
    ctx.fillStyle = i % 2 === 0 ? PALETTE.coral : PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(base.x - hw0, y0); ctx.lineTo(base.x + hw0, y0);
    ctx.lineTo(base.x + hw1, y1); ctx.lineTo(base.x - hw1, y1);
    ctx.closePath(); ctx.fill();
  }
  // Lamp room + roof + glow.
  ctx.fillStyle = '#07303c';
  ctx.fillRect(top.x - wHalf * 0.62, top.y - wHalf * 0.5, wHalf * 1.24, wHalf * 0.55);
  ctx.fillStyle = '#ffe9a0';
  ctx.fillRect(top.x - wHalf * 0.4, top.y - wHalf * 0.42, wHalf * 0.8, wHalf * 0.4);
  ctx.fillStyle = PALETTE.coralDark;
  ctx.beginPath();
  ctx.moveTo(top.x - wHalf * 0.85, top.y - wHalf * 0.5);
  ctx.lineTo(top.x, top.y - wHalf * 1.25);
  ctx.lineTo(top.x + wHalf * 0.85, top.y - wHalf * 0.5);
  ctx.closePath(); ctx.fill();
  const glow = ctx.createRadialGradient(top.x, top.y - wHalf * 0.2, 2, top.x, top.y - wHalf * 0.2, wHalf * 3.4);
  glow.addColorStop(0, 'rgba(255,233,160,0.8)');
  glow.addColorStop(1, 'rgba(255,233,160,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(top.x - wHalf * 3.4, top.y - wHalf * 3.6, wHalf * 6.8, wHalf * 6.8);
}

function drawBoats(ctx, world, project, t) {
  for (const boat of world.boats) {
    const bx = boat.x + Math.sin(boat.heading) * ((t * boat.speed) % 260);
    const bz = boat.z + Math.cos(boat.heading) * ((t * boat.speed) % 260);
    const p = project(bx, bz, 0);
    if (!p || p.d > 2400) continue;
    const s = clamp(p.scale * 30, 2, 70);
    if (s < 4) continue;
    // Wake V.
    ctx.strokeStyle = 'rgba(234,255,248,0.55)';
    ctx.lineWidth = Math.max(1, s * 0.07);
    ctx.beginPath();
    ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - s * 1.7, p.y + s * 0.5);
    ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + s * 1.7, p.y + s * 0.5);
    ctx.stroke();
    // Hull + sail.
    ctx.fillStyle = '#8a5a33';
    ctx.beginPath();
    ctx.moveTo(p.x - s * 0.85, p.y); ctx.lineTo(p.x + s * 0.85, p.y);
    ctx.lineTo(p.x + s * 0.55, p.y + s * 0.34); ctx.lineTo(p.x - s * 0.55, p.y + s * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#5b3a24'; ctx.lineWidth = Math.max(1.5, s * 0.07);
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x, p.y - s * 1.9); ctx.stroke();
    ctx.fillStyle = boat.sail;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 1.9); ctx.lineTo(p.x, p.y - s * 0.12); ctx.lineTo(p.x + s * 0.95, p.y - s * 0.12);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath();
    ctx.moveTo(p.x, p.y - s * 1.65); ctx.lineTo(p.x, p.y - s * 0.12); ctx.lineTo(p.x - s * 0.62, p.y - s * 0.12);
    ctx.closePath(); ctx.fill();
  }
}

function drawRunway(ctx, world, project, game) {
  const rw = world.runway;
  // Lane surface tint + centreline dashes.
  const a = project(rw.x - rw.halfWidth, rw.z0, 0);
  const b = project(rw.x + rw.halfWidth, rw.z0, 0);
  const c = project(rw.x + rw.halfWidth, rw.z1, 0);
  const d = project(rw.x - rw.halfWidth, rw.z1, 0);
  if (a && b && c && d) {
    ctx.fillStyle = 'rgba(234,255,248,0.3)';
    ctx.beginPath();
    ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.lineTo(d.x, d.y);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(d.x, d.y); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(b.x, b.y); ctx.lineTo(c.x, c.y); ctx.stroke();
  }
  for (let z = rw.z0; z <= rw.z1; z += 46) {
    const p0 = project(rw.x, z, 0), p1 = project(rw.x, z + 24, 0);
    if (!p0 || !p1) continue;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)';
    ctx.lineWidth = clamp(p0.scale * 3.4, 1, 9);
    ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
  }
  // Buoy rows: coral and cream floats bobbing on the swell.
  for (let z = rw.z0 - 40; z <= rw.z1 + 40; z += 62) {
    for (const side of [-1, 1]) {
      const bob = Math.sin(game.t * 2.2 + z * 0.05 + side) * 1.6;
      const p = project(rw.x + side * rw.halfWidth, z, 2 + bob);
      if (!p || p.d > 2400) continue;
      const r = clamp(p.scale * 10, 1.8, 34);
      ctx.fillStyle = 'rgba(234,255,248,0.7)';
      ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.72, r * 1.7, r * 0.42, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = ((z / 62) | 0) % 2 === 0 ? PALETTE.coral : PALETTE.gold;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = PALETTE.cream;
      ctx.beginPath(); ctx.arc(p.x, p.y - r * 0.18, r * 0.62, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#07303c';
      ctx.fillRect(p.x - r * 0.1, p.y - r * 1.7, r * 0.2, r * 0.85);
      ctx.fillStyle = PALETTE.coral;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - r * 1.7); ctx.lineTo(p.x + r * 1.15, p.y - r * 1.42); ctx.lineTo(p.x, p.y - r * 1.14);
      ctx.closePath(); ctx.fill();
    }
  }
  // Glidepath hoops on the landing approach.
  if (game.modeId === 'landing') {
    for (let i = 0; i < 4; i++) {
      const z = rw.z0 - 340 + i * 140;
      const alt = 84 - i * 22;
      const p = project(rw.x, z, alt);
      if (!p || p.d < 150) continue;
      const r = 34 * p.scale;
      ctx.strokeStyle = i === 3 ? 'rgba(47,191,113,0.95)' : 'rgba(255,183,3,0.9)';
      ctx.lineWidth = clamp(p.scale * 4.5, 2, 14);
      ctx.setLineDash([16, 11]);
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }
  }
}

function drawRing(ctx, ring, project, active, t) {
  const p = project(ring.x, ring.z, ring.alt);
  if (!p || p.d > 2600) return;
  const r = ring.radius * p.scale;
  if (r < 5) return;
  if (active) {
    const glow = ctx.createRadialGradient(p.x, p.y, r * 0.4, p.x, p.y, r * 1.55);
    glow.addColorStop(0, 'rgba(255,183,3,0)');
    glow.addColorStop(0.72, 'rgba(255,183,3,0.34)');
    glow.addColorStop(1, 'rgba(255,183,3,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(p.x - r * 1.6, p.y - r * 1.6, r * 3.2, r * 3.2);
    // Light pillar so the gate is findable across the lagoon.
    ctx.fillStyle = 'rgba(255,243,214,0.13)';
    ctx.fillRect(p.x - r * 0.1, p.y - r * 2.6, r * 0.2, r * 2.6);
  }
  const tube = Math.max(3, r * 0.17);
  ctx.strokeStyle = ring.passed ? 'rgba(180,220,215,0.4)' : PALETTE.coralDark;
  ctx.lineWidth = tube * 1.5;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = ring.passed ? 'rgba(220,240,235,0.45)' : PALETTE.coral;
  ctx.lineWidth = tube;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  // Cream dashes around the tube.
  ctx.strokeStyle = PALETTE.cream;
  ctx.lineWidth = tube * 0.42;
  ctx.setLineDash([r * 0.34, r * 0.3]);
  ctx.lineDashOffset = -t * r * 0.5;
  ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.stroke();
  ctx.setLineDash([]);
  // Mail-flag pennants around the rim.
  if (r > 42 && !ring.passed) {
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + t * 0.25;
      const fx = p.x + Math.cos(a) * r, fy = p.y + Math.sin(a) * r;
      const wave = Math.sin(t * 6 + i * 1.7) * r * 0.05;
      ctx.fillStyle = i % 3 === 0 ? PALETTE.gold : i % 3 === 1 ? PALETTE.cream : '#2a9d8f';
      ctx.beginPath();
      ctx.moveTo(fx, fy);
      ctx.lineTo(fx + Math.cos(a) * r * 0.24, fy + Math.sin(a) * r * 0.24 + wave);
      ctx.lineTo(fx - Math.sin(a) * r * 0.13, fy + Math.cos(a) * r * 0.13);
      ctx.closePath(); ctx.fill();
    }
  }
  // Banner naming the gate.
  if (active && r > 34) {
    const labelText = `${ring.label}`;
    ctx.font = `900 ${clamp(r * 0.24, 15, 40)}px ${FONT}`;
    const tw = ctx.measureText(labelText).width;
    const bw = tw + 36, bh = clamp(r * 0.36, 28, 58);
    const bx = p.x - bw / 2, by = p.y - r - bh - 12;
    roundedRect(ctx, bx, by, bw, bh, bh / 2);
    ctx.fillStyle = PALETTE.coral; ctx.fill();
    ctx.strokeStyle = PALETTE.cream; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(labelText, p.x, by + bh / 2 + 1);
    // Centre sparkle.
    ctx.strokeStyle = 'rgba(255,243,214,0.95)'; ctx.lineWidth = 3.5; ctx.lineCap = 'round';
    const sr = r * 0.14 * (1 + Math.sin(t * 5) * 0.2);
    ctx.beginPath();
    ctx.moveTo(p.x - sr, p.y); ctx.lineTo(p.x + sr, p.y);
    ctx.moveTo(p.x, p.y - sr); ctx.lineTo(p.x, p.y + sr);
    ctx.stroke();
  }
}

function drawRaft(ctx, target, project, t, rescue = false) {
  const p = project(target.x, target.z, 0);
  if (!p || p.d > 2600) return;
  const s = clamp(p.scale * 40, 3, 150);
  if (s < 4) return;
  // Target rings on the water.
  for (const [rr, col] of [[1.5, 'rgba(255,75,62,0.75)'], [1.05, 'rgba(255,243,214,0.85)'], [0.62, 'rgba(255,183,3,0.9)']]) {
    ctx.strokeStyle = col;
    ctx.lineWidth = clamp(s * 0.09, 1.5, 9);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, s * rr, s * rr * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
  }
  // Raft deck + mail crates + flag.
  ctx.fillStyle = '#a9713f';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, s * 0.62, s * 0.24, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#c98d52';
  ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 0.05, s * 0.56, s * 0.2, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8c98a';
  ctx.fillRect(p.x - s * 0.34, p.y - s * 0.42, s * 0.3, s * 0.3);
  ctx.fillRect(p.x + s * 0.04, p.y - s * 0.36, s * 0.26, s * 0.26);
  ctx.strokeStyle = '#8a5a33'; ctx.lineWidth = Math.max(1.5, s * 0.05);
  ctx.strokeRect(p.x - s * 0.34, p.y - s * 0.42, s * 0.3, s * 0.3);
  ctx.beginPath(); ctx.moveTo(p.x + s * 0.42, p.y - s * 0.1); ctx.lineTo(p.x + s * 0.42, p.y - s * 1.05); ctx.stroke();
  const wave = Math.sin(t * 7) * s * 0.06;
  ctx.fillStyle = rescue ? '#ff2e2e' : PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(p.x + s * 0.42, p.y - s * 1.05);
  ctx.lineTo(p.x + s * 1.05, p.y - s * 0.88 + wave);
  ctx.lineTo(p.x + s * 0.42, p.y - s * 0.68);
  ctx.closePath(); ctx.fill();
  if (rescue) {
    // Flare + light pillar so the raft screams through the rain.
    ctx.fillStyle = 'rgba(255,90,78,0.2)';
    ctx.fillRect(p.x - s * 0.12, p.y - s * 4.4, s * 0.24, s * 4.4);
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.arc(p.x, p.y - s * 1.5 + Math.sin(t * 4) * s * 0.12, Math.max(3, s * 0.13), 0, Math.PI * 2); ctx.fill();
  }
  if (s > 26) {
    ctx.font = `900 ${clamp(s * 0.3, 13, 30)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = 'rgba(4,43,56,0.75)';
    const tw = ctx.measureText(target.label).width;
    roundedRect(ctx, p.x - tw / 2 - 14, p.y + s * 0.42, tw + 28, clamp(s * 0.44, 22, 40), 10);
    ctx.fill();
    ctx.fillStyle = target.hit ? '#7be495' : '#fff3d6';
    ctx.fillText(target.hit ? `✓ ${target.label}` : target.label, p.x, p.y + s * 0.42 + clamp(s * 0.22, 11, 20));
  }
}

function drawBundlesAndSplashes(ctx, game, project) {
  for (const splash of game.cargo.splashes) {
    const p = project(splash.x, splash.z, 0);
    if (!p) continue;
    const r = (14 + splash.age * 46) * p.scale;
    ctx.strokeStyle = `rgba(234,255,248,${0.85 * (1 - splash.age / 4)})`;
    ctx.lineWidth = clamp(p.scale * 4, 1.5, 8);
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r, r * 0.36, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(p.x, p.y, r * 0.6, r * 0.22, 0, 0, Math.PI * 2); ctx.stroke();
  }
  for (const b of game.cargo.bundles) {
    if (b.landed) continue;
    const p = project(b.x, b.z, b.alt);
    if (!p) continue;
    const s = clamp(p.scale * 15, 3, 60);
    // Parachute canopy + lines + parcel.
    ctx.fillStyle = PALETTE.coral;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 1.5, s * 1.25, s * 0.62, 0, Math.PI, 0); ctx.fill();
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath(); ctx.ellipse(p.x, p.y - s * 1.5, s * 0.55, s * 0.62, 0, Math.PI, 0); ctx.fill();
    ctx.strokeStyle = 'rgba(7,48,60,0.8)'; ctx.lineWidth = Math.max(1, s * 0.06);
    for (const side of [-1, 0, 1]) {
      ctx.beginPath();
      ctx.moveTo(p.x + side * s * 1.15, p.y - s * 1.48);
      ctx.lineTo(p.x, p.y - s * 0.2);
      ctx.stroke();
    }
    ctx.fillStyle = '#e8c98a';
    ctx.fillRect(p.x - s * 0.5, p.y - s * 0.2, s, s * 0.8);
    ctx.strokeStyle = '#b98d4f'; ctx.strokeRect(p.x - s * 0.5, p.y - s * 0.2, s, s * 0.8);
    ctx.fillStyle = PALETTE.coralDark;
    ctx.font = `900 ${Math.max(8, s * 0.42)}px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('', p.x, p.y + s * 0.2);
  }
}

function drawGulls(ctx, world, project, t) {
  ctx.strokeStyle = 'rgba(255,255,255,0.92)';
  ctx.lineCap = 'round';
  for (const gull of world.gulls) {
    const a = t * 0.32 + gull.phase;
    const x = gull.x + Math.cos(a) * gull.orbit;
    const z = gull.z + Math.sin(a) * gull.orbit;
    const p = project(x, z, gull.alt + Math.sin(t * 1.7 + gull.phase) * 6);
    if (!p || p.d > 1800) continue;
    const s = clamp(p.scale * 13, 2, 30);
    if (s < 3.5) continue;
    const flap = Math.sin(t * 9 + gull.phase * 4) * s * 0.42;
    ctx.lineWidth = Math.max(1.4, s * 0.16);
    ctx.beginPath();
    ctx.moveTo(p.x - s, p.y - flap);
    ctx.quadraticCurveTo(p.x - s * 0.4, p.y + s * 0.18, p.x, p.y);
    ctx.quadraticCurveTo(p.x + s * 0.4, p.y + s * 0.18, p.x + s, p.y - flap);
    ctx.stroke();
  }
}

function drawParticles(ctx, game, project) {
  for (const pt of game.particles) {
    const p = project(pt.x, pt.z, pt.alt);
    if (!p) continue;
    const r = clamp(pt.size * p.scale, 1, 16);
    ctx.globalAlpha = clamp(1 - pt.age / pt.life, 0, 1);
    ctx.fillStyle = pt.color;
    if (pt.confetti) {
      ctx.save();
      ctx.translate(p.x, p.y); ctx.rotate(pt.age * 7 + pt.spin);
      ctx.fillRect(-r, -r * 0.45, r * 2, r * 0.9);
      ctx.restore();
    } else {
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.globalAlpha = 1;
}

function drawRain(ctx, w, h, game) {
  if (!game.weather.storm) return;
  ctx.strokeStyle = 'rgba(200,230,240,0.5)';
  ctx.lineWidth = 2; ctx.lineCap = 'round';
  const slant = game.weather.gustX * 2.4;
  for (let i = 0; i < 170; i++) {
    const seedX = (i * 173) % w;
    const seedY = (i * 311 + Math.floor(game.t * 620)) % (h + 80);
    const x = (seedX + game.t * slant * 3) % (w + 60) - 30;
    const y = seedY - 40;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + slant * 0.55, y + 26); ctx.stroke();
  }
  ctx.fillStyle = 'rgba(24,44,56,0.16)';
  ctx.fillRect(0, 0, w, h);
}

// Mode-select cards on the title screen (shared with main.js click handling).
export function modeCardRects(w, h) {
  const cardW = Math.min(232, (w - 90) / 5);
  const total = cardW * 5 + 14 * 4;
  const x0 = (w - total) / 2;
  return MODES.map((mode, i) => ({ mode, x: x0 + i * (cardW + 14), y: h - 196, w: cardW, h: 158 }));
}

function drawTitle(ctx, w, h, game) {
  ctx.fillStyle = 'rgba(4,43,56,0.28)';
  ctx.fillRect(0, 0, w, h);
  // Title block with stamp-perforation edge.
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 92px ${FONT}`;
  ctx.fillStyle = 'rgba(7,48,60,0.55)';
  ctx.fillText('CORAL POST', w / 2 + 4, 92);
  const titleGrad = ctx.createLinearGradient(0, 40, 0, 140);
  titleGrad.addColorStop(0, '#fff3d6'); titleGrad.addColorStop(0.55, '#ffd166'); titleGrad.addColorStop(1, '#ff8a5c');
  ctx.fillStyle = titleGrad;
  ctx.fillText('CORAL POST', w / 2, 88);
  ctx.font = `900 34px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(' S E A P L A N E   M A I L   R U N  ', w / 2, 152);
  ctx.font = `700 19px ${FONT}`;
  ctx.fillStyle = '#d9fff4';
  ctx.fillText('Deliver the mail across the turquoise lagoon — rings, cargo, water landings and a storm rescue.', w / 2, 188);

  // Difficulty selector line.
  const diff = DIFFICULTIES[game.difficulty];
  glassPanel(ctx, w / 2 - 330, 208, 660, 44, 14);
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = '#8fe8dc';
  ctx.fillText('DIFFICULTY  [LEFT / RIGHT]', w / 2 - 150, 231);
  ctx.fillStyle = '#ffd166';
  ctx.fillText(diff.name, w / 2 + 88, 231);

  // Mode cards.
  for (const rect of modeCardRects(w, h)) {
    const selected = rect.mode.id === game.modeId;
    glassPanel(ctx, rect.x, rect.y, rect.w, rect.h, 18);
    if (selected) {
      ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
      roundedRect(ctx, rect.x, rect.y, rect.w, rect.h, 18); ctx.stroke();
    }
    ctx.fillStyle = selected ? PALETTE.coral : 'rgba(255,255,255,0.18)';
    ctx.beginPath(); ctx.arc(rect.x + rect.w / 2, rect.y + 34, 21, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = `900 24px ${FONT}`;
    ctx.fillText(rect.mode.key, rect.x + rect.w / 2, rect.y + 35);
    ctx.font = `900 20px ${FONT}`;
    ctx.fillStyle = '#fff3d6';
    ctx.fillText(rect.mode.title, rect.x + rect.w / 2, rect.y + 74);
    ctx.font = `600 14px ${FONT}`;
    ctx.fillStyle = '#c9f2e8';
    wrapText(ctx, rect.mode.blurb, rect.x + rect.w / 2, rect.y + 96, rect.w - 26, 18);
  }
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('Press 1–5 or click a sortie  •  ENTER to take off  •  Arrows/A,D steer  •  W/S throttle  •  SPACE drop  •  C camera  •  P pause  •  H help', w / 2, h - 18);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '', yy = y;
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxWidth && line) {
      ctx.fillText(line, cx, yy);
      line = word; yy += lineHeight;
    } else line = test;
  }
  if (line) ctx.fillText(line, cx, yy);
}

function drawEndScreen(ctx, w, h, game) {
  const result = game.mission.result;
  if (!result) return;
  ctx.fillStyle = result.won ? 'rgba(4,60,50,0.42)' : 'rgba(60,18,14,0.5)';
  ctx.fillRect(0, 0, w, h);
  const pw = 640, ph = 430, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
  glassPanel(ctx, px, py, pw, ph, 26);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  if (result.won) {
    // Postmaster trophy.
    const tx = w / 2, ty = py + 104;
    ctx.fillStyle = PALETTE.gold;
    ctx.beginPath();
    ctx.moveTo(tx - 52, ty - 58); ctx.lineTo(tx + 52, ty - 58);
    ctx.quadraticCurveTo(tx + 48, ty + 18, tx + 16, ty + 34);
    ctx.lineTo(tx + 16, ty + 58); ctx.lineTo(tx - 16, ty + 58); ctx.lineTo(tx - 16, ty + 34);
    ctx.quadraticCurveTo(tx - 48, ty + 18, tx - 52, ty - 58);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 10;
    ctx.beginPath(); ctx.arc(tx - 62, ty - 30, 26, Math.PI * 0.5, Math.PI * 1.55); ctx.stroke();
    ctx.beginPath(); ctx.arc(tx + 62, ty - 30, 26, Math.PI * 1.45, Math.PI * 0.5); ctx.stroke();
    ctx.fillRect(tx - 42, ty + 58, 84, 13);
    ctx.fillStyle = PALETTE.coralDark;
    ctx.font = `900 40px ${FONT}`;
    ctx.fillText('', tx, ty - 16);
  } else {
    ctx.font = `900 84px ${FONT}`;
    ctx.fillStyle = '#ff8a7a';
    ctx.fillText('💦', w / 2, py + 92);
  }
  ctx.font = `900 46px ${FONT}`;
  ctx.fillStyle = result.won ? '#ffd166' : '#ffb3a3';
  ctx.fillText(result.title, w / 2, py + 196);
  ctx.font = `700 21px ${FONT}`;
  ctx.fillStyle = '#eafff8';
  wrapText(ctx, result.detail, w / 2, py + 238, pw - 90, 28);
  ctx.font = `900 30px ${FONT}`;
  ctx.fillStyle = '#fff3d6';
  ctx.fillText(`SCORE  ${game.mission.score.toLocaleString('en-US')}    BEST COMBO  ×${Math.max(1, game.mission.bestCombo)}`, w / 2, py + 322);
  ctx.font = `800 20px ${FONT}`;
  ctx.fillStyle = '#8fe8dc';
  ctx.fillText('ENTER / R — fly it again      ESC — back to the dock (mode select)', w / 2, py + 372);
}

function drawPauseHelp(ctx, w, h, game) {
  ctx.fillStyle = 'rgba(4,43,56,0.55)';
  ctx.fillRect(0, 0, w, h);
  const pw = 620, ph = 470, px = w / 2 - pw / 2, py = h / 2 - ph / 2;
  glassPanel(ctx, px, py, pw, ph, 24);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.font = `900 42px ${FONT}`;
  ctx.fillStyle = '#ffd166';
  ctx.fillText(game.state === 'help' ? 'HOW TO FLY THE MAIL' : 'PAUSED — FLOATING', w / 2, py + 52);
  const lines = [
    ['↑ / ↓  or mouse', 'pitch (pull ↓ to climb, like a stick)'],
    ['← →  or  A / D', 'bank — banked wings are what turn you'],
    ['Q / E', 'rudder trim'],
    ['W / S  (Shift / Ctrl)', 'throttle up / down'],
    ['SPACE', 'drop a mail bundle / rescue kit'],
    ['C', 'chase ⇄ cockpit camera'],
    ['1 – 5', 'pick a sortie at the dock'],
    ['P / H / M / R', 'pause / help / mute / restart'],
    ['', ''],
    ['Watch it:', 'slow + nose-high = stall. Low fuel?'],
    ['', 'land gently on water to refuel.'],
  ];
  ctx.font = `700 20px ${FONT}`;
  lines.forEach(([key, desc], i) => {
    const y = py + 108 + i * 31;
    ctx.textAlign = 'right'; ctx.fillStyle = '#ffd166';
    ctx.fillText(key, w / 2 - 18, y);
    ctx.textAlign = 'left'; ctx.fillStyle = '#eafff8';
    ctx.fillText(desc, w / 2 + 4, y);
  });
  ctx.textAlign = 'center';
  ctx.font = `800 19px ${FONT}`;
  ctx.fillStyle = '#8fe8dc';
  ctx.fillText('P or ESC to keep flying', w / 2, py + ph - 30);
}

// One full frame. `game.state`: title | playing | paused | help | won | lost.
export function drawScene(ctx, w, h, game) {
  const horizon = drawSky(ctx, w, h, game);
  const project = makeProjector(game, w, h);
  drawSea(ctx, w, h, game, horizon, project);

  // World objects far-to-near so nearer islands overlap farther ones.
  const islands = [...game.world.islands]
    .map((isl) => ({ isl, d: Math.hypot(isl.x - game.plane.x, isl.z - game.plane.z) }))
    .sort((a, b) => b.d - a.d);
  for (const { isl } of islands) drawIsland(ctx, isl, project, game);
  drawRunway(ctx, game.world, project, game);
  drawBoats(ctx, game.world, project, game.t);
  if (game.modeId === 'cargo' || game.state === 'title') {
    for (const target of game.cargoTargets) drawRaft(ctx, target, project, game.t);
  }
  if (game.modeId === 'storm') drawRaft(ctx, game.rescue, project, game.t, true);
  drawLighthouse(ctx, game.world, project, game.t);
  // Upcoming rings first, active ring last so it pops. Rings belong to the
  // circuit / free-flight sorties (and the title backdrop), not other modes.
  const showRings = game.modeId === 'circuit' || game.modeId === 'free' || game.state === 'title';
  if (showRings) {
    game.rings.forEach((ring, i) => {
      if (i !== game.activeRing) drawRing(ctx, ring, project, false, game.t);
    });
  }
  const active = game.rings[game.activeRing];
  if (active && (game.modeId === 'circuit' || game.modeId === 'free' || game.state === 'title')) {
    drawRing(ctx, active, project, true, game.t);
  }
  drawBundlesAndSplashes(ctx, game, project);
  drawGulls(ctx, game.world, project, game.t);
  drawParticles(ctx, game, project);

  // Plane shadow on the water below.
  const shadow = project(game.plane.x, game.plane.z + 26, 0);
  if (shadow && game.plane.alt < 300) {
    const sr = clamp(90 * shadow.scale, 10, 190) * clamp(1 - game.plane.alt / 380, 0.25, 1);
    ctx.fillStyle = `rgba(4,60,70,${0.34 * clamp(1 - game.plane.alt / 340, 0, 1)})`;
    ctx.beginPath(); ctx.ellipse(shadow.x, shadow.y, sr, sr * 0.26, 0, 0, Math.PI * 2); ctx.fill();
  }

  // The hero seaplane, big and centred (smaller + higher on the title dock).
  const title = game.state === 'title';
  const planeSize = title ? Math.min(w, h) * 0.33 : Math.min(w, h) * 0.375;
  const planeCx = w / 2 - game.camLagX * 0.6;
  const planeCy = title ? h * 0.47 : h * 0.585 - game.camLagY * 0.5;
  if (game.camera === 'cockpit' && !title) {
    drawCockpit(ctx, w, h, game.plane, game.t);
  } else {
    drawSpray(ctx, planeCx, planeCy, planeSize, game.plane, game.t);
    drawSeaplane(ctx, planeCx, planeCy, planeSize, game.plane, game.t);
  }

  drawRain(ctx, w, h, game);

  // Soft vignette for contrast at the edges.
  const vig = ctx.createRadialGradient(w / 2, h / 2, h * 0.42, w / 2, h / 2, h * 0.95);
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, 'rgba(3,32,42,0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  if (title) drawTitle(ctx, w, h, game);
  else {
    drawHUD(ctx, w, h, game);
    if (game.state === 'won' || game.state === 'lost') drawEndScreen(ctx, w, h, game);
    if (game.state === 'paused' || game.state === 'help') drawPauseHelp(ctx, w, h, game);
  }
}
