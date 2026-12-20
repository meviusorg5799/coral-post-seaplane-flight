// hud.js — lit glass instruments: altitude / airspeed / heading compass tape,
// artificial horizon, throttle + fuel + hull bars, vertical speed, score and
// combo, mail remaining, mission timer, wind, and the archipelago minimap chart.

import { PALETTE } from './world.js';
import { knots, feet, headingDeg } from './physics.js';
import { windLabel } from './weather.js';
import { roundedRect } from './seaplane.js';

const FONT = '"Trebuchet MS", "Segoe UI", sans-serif';

export function glassPanel(ctx, x, y, w, h, r = 16) {
  ctx.save();
  roundedRect(ctx, x, y, w, h, r);
  ctx.fillStyle = PALETTE.glass; ctx.fill();
  ctx.strokeStyle = 'rgba(255,243,214,0.65)'; ctx.lineWidth = 2; ctx.stroke();
  ctx.strokeStyle = 'rgba(95,227,207,0.35)'; ctx.lineWidth = 1;
  roundedRect(ctx, x + 3, y + 3, w - 6, h - 6, r - 3); ctx.stroke();
  ctx.restore();
}

function label(ctx, text, x, y, size = 13, color = '#8fe8dc', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `800 ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillText(text, x, y);
}

function bigNumber(ctx, text, x, y, size = 38, color = '#fff3d6', align = 'left') {
  ctx.fillStyle = color;
  ctx.font = `900 ${size}px ${FONT}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.45)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 2;
  ctx.fillText(text, x, y);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
}

function bar(ctx, x, y, w, frac, color) {
  roundedRect(ctx, x, y, w, 12, 6);
  ctx.fillStyle = 'rgba(255,255,255,0.16)'; ctx.fill();
  if (frac > 0.01) {
    roundedRect(ctx, x, y, Math.max(12, w * Math.min(1, frac)), 12, 6);
    ctx.fillStyle = color; ctx.fill();
  }
}

// Heading compass tape across the top centre, with cardinal letters lit.
export function drawCompassTape(ctx, w, plane) {
  const cw = 430, cx = w / 2, y = 14;
  glassPanel(ctx, cx - cw / 2, y, cw, 52, 14);
  const hdg = headingDeg(plane);
  ctx.save();
  roundedRect(ctx, cx - cw / 2 + 6, y + 4, cw - 12, 44, 10);
  ctx.clip();
  const pxPerDeg = 3.4;
  const cardinals = { 0: 'N', 45: 'NE', 90: 'E', 135: 'SE', 180: 'S', 225: 'SW', 270: 'W', 315: 'NW' };
  for (let abs = Math.floor((hdg - 72) / 5) * 5; abs <= hdg + 72; abs += 5) {
    const deg = ((abs % 360) + 360) % 360;
    const x = cx + (abs - hdg) * pxPerDeg;
    if (cardinals[deg]) {
      label(ctx, cardinals[deg], x, y + 20, deg % 90 === 0 ? 22 : 15,
        deg === 0 ? '#ffb703' : '#fff3d6', 'center');
    } else if (deg % 10 === 0) {
      label(ctx, String(deg / 10), x, y + 38, 12, '#8fe8dc', 'center');
    }
    ctx.fillStyle = 'rgba(255,243,214,0.7)';
    ctx.fillRect(x - 1, y + 46, 2, deg % 10 === 0 ? 9 : 5);
  }
  ctx.restore();
  // Centre lubber line + digital heading pill under the tape.
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(cx - 9, y + 2); ctx.lineTo(cx + 9, y + 2); ctx.lineTo(cx, y + 16);
  ctx.closePath(); ctx.fill();
  glassPanel(ctx, cx - 86, y + 58, 172, 40, 12);
  bigNumber(ctx, `${String(hdg).padStart(3, '0')}°`, cx - 24, y + 79, 27, '#fff3d6', 'center');
  label(ctx, 'HEADING', cx + 42, y + 79, 12, '#8fe8dc', 'center');
}

// Artificial horizon ball that rolls and pitches with the plane.
export function drawHorizon(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.6;
  ctx.fillStyle = '#2fb9d8'; ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = '#0e8296'; ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = PALETTE.cream; ctx.fillRect(-r * 1.6, pitchPx - 2, r * 3.2, 4);
  ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 2;
  for (const p of [-0.5, -0.25, 0.25, 0.5]) {
    const yy = pitchPx + p * r * 1.4;
    ctx.beginPath(); ctx.moveTo(-r * 0.34, yy); ctx.lineTo(r * 0.34, yy); ctx.stroke();
  }
  ctx.restore();
  ctx.strokeStyle = 'rgba(255,243,214,0.8)'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  // Fixed aircraft symbol.
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 5; ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - r * 0.62, cy); ctx.lineTo(cx - r * 0.18, cy); ctx.lineTo(cx, cy + r * 0.16);
  ctx.lineTo(cx + r * 0.18, cy); ctx.lineTo(cx + r * 0.62, cy);
  ctx.stroke();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(cx, cy, 4, 0, Math.PI * 2); ctx.fill();
}

// Archipelago chart: islands, rings, rafts, runway, plane arrow.
export function drawMinimap(ctx, x, y, size, game) {
  glassPanel(ctx, x, y, size, size, 16);
  const { world, plane } = game;
  const map = (wx, wz) => [
    x + size / 2 + (wx / 3000) * size,
    y + size - 14 - ((wz + 900) / 3600) * (size - 28),
  ];
  ctx.save();
  roundedRect(ctx, x + 4, y + 4, size - 8, size - 8, 13);
  ctx.clip();
  ctx.fillStyle = '#0a6d84'; ctx.fillRect(x, y, size, size);
  ctx.strokeStyle = 'rgba(143,232,220,0.25)'; ctx.lineWidth = 1;
  for (let i = 1; i < 4; i++) {
    ctx.beginPath(); ctx.moveTo(x + (size / 4) * i, y); ctx.lineTo(x + (size / 4) * i, y + size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x, y + (size / 4) * i); ctx.lineTo(x + size, y + (size / 4) * i); ctx.stroke();
  }
  for (const isl of world.islands) {
    const [ix, iy] = map(isl.x, isl.z);
    const r = Math.max(5, (isl.r / 3000) * size);
    ctx.fillStyle = isl.kind === 'volcano' ? '#7a5a43' : '#2fbf71';
    ctx.beginPath(); ctx.ellipse(ix, iy, r, r * 0.78, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = PALETTE.sand; ctx.lineWidth = 2.5; ctx.stroke();
  }
  // Water runway lane.
  const [rx0, ry0] = map(world.runway.x, world.runway.z0);
  const [rx1, ry1] = map(world.runway.x, world.runway.z1);
  ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([6, 5]);
  ctx.beginPath(); ctx.moveTo(rx0, ry0); ctx.lineTo(rx1, ry1); ctx.stroke();
  ctx.setLineDash([]);
  // Rings: passed dim, active pulsing coral, upcoming cream.
  game.rings.forEach((ring, i) => {
    const [px, py] = map(ring.x, ring.z);
    ctx.beginPath(); ctx.arc(px, py, i === game.activeRing ? 8 : 5.5, 0, Math.PI * 2);
    ctx.fillStyle = ring.passed ? 'rgba(255,255,255,0.35)' : i === game.activeRing ? PALETTE.coral : PALETTE.gold;
    ctx.fill();
    ctx.strokeStyle = '#07303c'; ctx.lineWidth = 1.5; ctx.stroke();
  });
  for (const target of (game.modeId === 'cargo' ? game.cargoTargets : [])) {
    const [px, py] = map(target.x, target.z);
    ctx.fillStyle = target.hit ? '#2fbf71' : '#ff8fa3';
    ctx.fillRect(px - 4, py - 4, 8, 8);
  }
  if (game.modeId === 'storm') {
    const [px, py] = map(game.rescue.x, game.rescue.z);
    ctx.fillStyle = '#ff2e2e';
    ctx.beginPath(); ctx.arc(px, py, 8, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.font = `900 12px ${FONT}`;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText('+', px, py);
  }
  // Plane arrow.
  const [px, py] = map(plane.x, plane.z);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(plane.heading);
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = PALETTE.coralDark; ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -13); ctx.lineTo(8, 9); ctx.lineTo(0, 4); ctx.lineTo(-8, 9);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
  ctx.restore();
  label(ctx, 'LAGOON CHART', x + size / 2, y + 16, 12, '#8fe8dc', 'center');
  label(ctx, 'N', x + size - 16, y + 16, 13, '#ffb703', 'center');
}

function formatTime(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// The full lit HUD. `game` carries plane, mission, cargo, rings and weather.
export function drawHUD(ctx, w, h, game) {
  const { plane, mission, cargo } = game;
  drawCompassTape(ctx, w, plane);

  // Left instrument stack: altitude, airspeed, vertical speed.
  glassPanel(ctx, 18, 96, 196, 218);
  label(ctx, 'ALTITUDE', 36, 122);
  bigNumber(ctx, `${feet(plane).toLocaleString('en-US')}`, 36, 154, 42);
  label(ctx, 'FEET', 172, 156, 13, '#8fe8dc', 'right');
  label(ctx, 'AIRSPEED', 36, 196);
  bigNumber(ctx, `${knots(plane)}`, 36, 228, 42, plane.stalled ? '#ff5a4e' : '#fff3d6');
  label(ctx, 'KNOTS', 172, 230, 13, '#8fe8dc', 'right');
  label(ctx, 'VERT SPEED', 36, 268);
  const vs = Math.round(plane.vspeed * 197);
  bigNumber(ctx, `${vs >= 0 ? '+' : ''}${vs}`, 36, 294, 26, vs < -900 ? '#ff5a4e' : '#bff3e2');
  label(ctx, 'FT/MIN', 172, 296, 12, '#8fe8dc', 'right');
  if (plane.stalled) {
    ctx.fillStyle = '#ff2e2e';
    roundedRect(ctx, 30, 316, 172, 0, 0); // (stall banner drawn centre-screen)
  }

  // Right stack: score, combo, mail, timer, wind.
  glassPanel(ctx, w - 214, 96, 196, 218);
  label(ctx, 'SCORE', w - 196, 122);
  bigNumber(ctx, mission.score.toLocaleString('en-US'), w - 196, 152, 36, '#ffd166');
  label(ctx, 'COMBO', w - 196, 188);
  bigNumber(ctx, `×${Math.max(1, mission.combo)}`, w - 196, 214, 30,
    mission.combo >= 3 ? '#ffb703' : '#fff3d6');
  const mailLeft = game.modeId === 'circuit' || game.modeId === 'free'
    ? game.rings.filter((r) => !r.passed).length
    : cargo.remaining;
  label(ctx, game.modeId === 'landing' ? 'WATER LANE'
    : game.modeId === 'circuit' || game.modeId === 'free' ? 'RINGS LEFT' : 'MAIL BUNDLES', w - 196, 248);
  bigNumber(ctx, game.modeId === 'landing' ? 'BUOYS' : `${mailLeft}`, w - 196, 274, 30);
  label(ctx, mission.timeLeft > 0 ? `TIME ${formatTime(mission.timeLeft)}` : 'FREE FLIGHT',
    w - 196, 300, 16, mission.timeLeft > 0 && mission.timeLeft < 30 ? '#ff5a4e' : '#bff3e2');

  // Bottom-left minimap chart.
  drawMinimap(ctx, 18, h - 218, 200, game);

  // Bottom-right: horizon ball + throttle / fuel / hull bars + wind.
  glassPanel(ctx, w - 262, h - 218, 244, 200);
  drawHorizon(ctx, w - 196, h - 150, 52, plane);
  label(ctx, 'THROTTLE', w - 128, h - 196, 12);
  bar(ctx, w - 128, h - 184, 96, plane.throttle, PALETTE.gold);
  label(ctx, 'FUEL', w - 128, h - 158, 12, plane.fuel < 22 ? '#ff5a4e' : '#8fe8dc');
  bar(ctx, w - 128, h - 146, 96, plane.fuel / 100, plane.fuel < 22 ? '#ff5a4e' : '#2fbf71');
  label(ctx, 'HULL', w - 128, h - 120, 12, plane.hull < 40 ? '#ff5a4e' : '#8fe8dc');
  bar(ctx, w - 128, h - 108, 96, plane.hull / 100, plane.hull < 40 ? '#ff5a4e' : '#4fc3d9');
  label(ctx, `WIND ${windLabel(game.weather)}`, w - 140, h - 76, 14, '#bff3e2', 'center');
  label(ctx, game.camera === 'cockpit' ? 'COCKPIT CAM [C]' : 'CHASE CAM [C]',
    w - 140, h - 52, 12, '#8fe8dc', 'center');

  // Objective strip, bottom centre (font shrinks to fit the panel).
  glassPanel(ctx, w / 2 - 330, h - 64, 660, 48, 14);
  ctx.font = `800 19px ${FONT}`;
  const objWidth = ctx.measureText(game.objectiveLine).width;
  label(ctx, game.objectiveLine, w / 2, h - 40,
    objWidth > 620 ? Math.max(13, 19 * 620 / objWidth) : 19, '#fff3d6', 'center');

  // Guide arrow to the active target, under the compass (hidden when close:
  // the ring itself is already centred in view then).
  if (game.guide && game.guide.range > 330) {
    const gx = w / 2, gy = 142;
    ctx.save();
    ctx.translate(gx, gy); ctx.rotate(game.guide.relBearing);
    ctx.fillStyle = PALETTE.coral;
    ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -24); ctx.lineTo(15, 14); ctx.lineTo(0, 5); ctx.lineTo(-15, 14);
    ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.restore();
    label(ctx, `${Math.round(game.guide.range)} m`, gx, gy + 34, 15, '#fff3d6', 'center');
  }

  // Centre banners: combo calls, stall warning, mission banner.
  if (mission.bannerTimer > 0 && mission.banner) {
    ctx.save();
    ctx.font = `900 33px ${FONT}`;
    const tw = ctx.measureText(mission.banner).width;
    glassPanel(ctx, w / 2 - tw / 2 - 30, 188, tw + 60, 56, 16);
    bigNumber(ctx, mission.banner, w / 2, 217, 33, '#ffd166', 'center');
    ctx.restore();
  }
  if (plane.stalled) {
    const blink = Math.floor(game.t * 3) % 2 === 0;
    if (blink) {
      glassPanel(ctx, w / 2 - 190, 282, 380, 54, 14);
      bigNumber(ctx, '⚠ STALL — NOSE DOWN', w / 2, 310, 30, '#ff5a4e', 'center');
    }
  }
  if (plane.fuel < 22 && plane.fuel > 0) {
    label(ctx, 'LOW FUEL — LAND ON WATER TO REFUEL', w / 2, 352, 17, '#ffb703', 'center');
  }
}
