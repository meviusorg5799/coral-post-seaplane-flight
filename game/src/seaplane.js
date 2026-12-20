// seaplane.js — the hero aircraft, drawn big in chase view: a coral-red and
// cream high-wing twin-float seaplane with struts, spinning prop blur, pilot,
// mail sacks, ribbon trail and water spray. Also the cockpit nose view panel.

import { PALETTE } from './world.js';

// A drawn envelope mark (no font glyph dependency) for roundels and the fin.
function drawEnvelopeMark(ctx, cx, cy, w) {
  const h = w * 0.66;
  ctx.save();
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = PALETTE.coralDark;
  ctx.lineWidth = Math.max(1.6, w * 0.09);
  ctx.beginPath(); ctx.rect(cx - w / 2, cy - h / 2, w, h); ctx.fill(); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(cx - w / 2, cy - h / 2);
  ctx.lineTo(cx, cy + h * 0.16);
  ctx.lineTo(cx + w / 2, cy - h / 2);
  ctx.stroke();
  ctx.restore();
}

function roundedRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

// Draw the seaplane centred at (cx, cy), `size` = half wingspan in pixels.
// Banked by plane.roll, nose lifted by plane.pitch, prop blurred by throttle.
export function drawSeaplane(ctx, cx, cy, size, plane, t) {
  const s = size / 300; // design space: 600 px wingspan at size 300
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(plane.roll * 0.82);
  ctx.scale(s, s * 0.8); // foreshorten: chase camera looks along the fuselage
  const lift = -plane.pitch * 46;
  ctx.translate(0, lift);

  // Ribbon trail streaming from the wingtips (mail-route pennants).
  for (const side of [-1, 1]) {
    ctx.beginPath();
    for (let i = 0; i <= 14; i++) {
      const k = i / 14;
      const x = side * 292 - side * k * 26 + Math.sin(t * 7 + k * 9 + side) * 12 * k;
      const y = -38 + k * 128 + Math.sin(t * 5.2 + k * 7) * 9 * k;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = side < 0 ? 'rgba(255,183,3,0.85)' : 'rgba(255,75,62,0.85)';
    ctx.lineWidth = 7; ctx.lineCap = 'round'; ctx.stroke();
  }

  // Twin floats (pontoons) with struts — the seaplane signature.
  for (const side of [-1, 1]) {
    const fx = side * 118;
    // struts from fuselage down to float
    ctx.strokeStyle = '#8a3324'; ctx.lineWidth = 9; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(side * 34, 58); ctx.lineTo(fx, 138); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 30, -6); ctx.lineTo(fx + side * 8, 128); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(side * 60, 30); ctx.lineTo(fx - side * 34, 132); ctx.stroke();
    // float body: long tapered pontoon, coral top, cream belly, step notch
    const grad = ctx.createLinearGradient(fx - 30, 0, fx + 30, 0);
    grad.addColorStop(0, PALETTE.coralDark); grad.addColorStop(0.45, PALETTE.coral);
    grad.addColorStop(0.62, '#ff7a5c'); grad.addColorStop(1, PALETTE.coralDark);
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(fx - 27, 196);
    ctx.quadraticCurveTo(fx - 30, 118, fx - 13, 74);   // upswept bow
    ctx.quadraticCurveTo(fx, 58, fx + 14, 76);
    ctx.quadraticCurveTo(fx + 29, 126, fx + 24, 198);
    ctx.quadraticCurveTo(fx, 214, fx - 27, 196);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath();
    ctx.moveTo(fx - 24, 168); ctx.lineTo(fx + 22, 168);
    ctx.quadraticCurveTo(fx + 24, 198, fx, 210);
    ctx.quadraticCurveTo(fx - 26, 198, fx - 24, 168);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = PALETTE.gold;
    ctx.fillRect(fx - 25, 158, 48, 9);
  }
  // Cross brace between floats.
  ctx.strokeStyle = '#8a3324'; ctx.lineWidth = 7;
  ctx.beginPath(); ctx.moveTo(-118, 150); ctx.lineTo(118, 150); ctx.stroke();

  // Tailplane + fin at the near (bottom) end, closest to camera.
  ctx.fillStyle = PALETTE.coral;
  ctx.beginPath();
  ctx.moveTo(-128, 196); ctx.quadraticCurveTo(0, 168, 128, 196);
  ctx.quadraticCurveTo(118, 226, 60, 224); ctx.lineTo(-60, 224);
  ctx.quadraticCurveTo(-118, 226, -128, 196); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.cream;
  ctx.fillRect(-128, 202, 34, 16); ctx.fillRect(94, 202, 34, 16);
  // Fin with cream flash and mail roundel.
  ctx.fillStyle = PALETTE.coralDark;
  ctx.beginPath();
  ctx.moveTo(-8, 222); ctx.quadraticCurveTo(-4, 128, 26, 108);
  ctx.quadraticCurveTo(44, 150, 30, 222); ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.arc(16, 168, 17, 0, Math.PI * 2); ctx.fill();
  drawEnvelopeMark(ctx, 16, 168, 21);
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';

  // Fuselage: tapered body running away from camera toward the nose.
  const body = ctx.createLinearGradient(-64, 0, 64, 0);
  body.addColorStop(0, '#c92a20'); body.addColorStop(0.32, PALETTE.coral);
  body.addColorStop(0.52, '#ff8a66'); body.addColorStop(0.75, PALETTE.coral);
  body.addColorStop(1, '#b3241a');
  ctx.fillStyle = body;
  ctx.beginPath();
  ctx.moveTo(-46, 214);
  ctx.quadraticCurveTo(-66, 90, -52, -6);
  ctx.quadraticCurveTo(-44, -96, -20, -138);
  ctx.quadraticCurveTo(0, -152, 20, -138);
  ctx.quadraticCurveTo(44, -96, 52, -6);
  ctx.quadraticCurveTo(66, 90, 46, 214);
  ctx.quadraticCurveTo(0, 232, -46, 214);
  ctx.closePath(); ctx.fill();
  // Cream cheatline + gold pinstripe down the spine.
  ctx.strokeStyle = PALETTE.cream; ctx.lineWidth = 13;
  ctx.beginPath(); ctx.moveTo(0, 218); ctx.quadraticCurveTo(3, 60, 0, -128); ctx.stroke();
  ctx.strokeStyle = PALETTE.gold; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-11, 214); ctx.quadraticCurveTo(-8, 60, -10, -120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(11, 214); ctx.quadraticCurveTo(14, 60, 10, -120); ctx.stroke();

  // Mail sacks visible behind the cabin.
  for (const [mx, my, mr] of [[-26, 118, 27], [24, 126, 24], [0, 92, 22]]) {
    ctx.fillStyle = '#e8c98a';
    ctx.beginPath(); ctx.ellipse(mx, my, mr, mr * 0.82, 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#b98d4f'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = PALETTE.coralDark;
    ctx.font = '900 15px "Trebuchet MS", sans-serif';
    ctx.fillText('MAIL', mx, my + 1);
  }

  // High wing: the big coral slab that reads at thumbnail size.
  const wing = ctx.createLinearGradient(-300, 0, 300, 0);
  wing.addColorStop(0, '#c92a20'); wing.addColorStop(0.18, PALETTE.coral);
  wing.addColorStop(0.5, '#ff7a5c'); wing.addColorStop(0.82, PALETTE.coral);
  wing.addColorStop(1, '#c92a20');
  ctx.fillStyle = wing;
  ctx.beginPath();
  ctx.moveTo(-300, -14);
  ctx.quadraticCurveTo(-160, -58, -40, -62);
  ctx.lineTo(40, -62);
  ctx.quadraticCurveTo(160, -58, 300, -14);
  ctx.quadraticCurveTo(306, 8, 282, 16);
  ctx.quadraticCurveTo(150, -8, 44, -6);
  ctx.lineTo(-44, -6);
  ctx.quadraticCurveTo(-150, -8, -282, 16);
  ctx.quadraticCurveTo(-306, 8, -300, -14);
  ctx.closePath(); ctx.fill();
  // Cream wingtips + gold leading edge + rib lines + roundels.
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath(); ctx.moveTo(-300, -14); ctx.quadraticCurveTo(-262, -34, -228, -42);
  ctx.lineTo(-224, -4); ctx.quadraticCurveTo(-262, 6, -282, 16);
  ctx.quadraticCurveTo(-306, 8, -300, -14); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(300, -14); ctx.quadraticCurveTo(262, -34, 228, -42);
  ctx.lineTo(224, -4); ctx.quadraticCurveTo(262, 6, 282, 16);
  ctx.quadraticCurveTo(306, 8, 300, -14); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = 'rgba(122,26,18,0.45)'; ctx.lineWidth = 3;
  for (let i = -6; i <= 6; i++) {
    if (i === 0) continue;
    ctx.beginPath(); ctx.moveTo(i * 42, -52 + Math.abs(i) * 4); ctx.lineTo(i * 44, -8); ctx.stroke();
  }
  for (const side of [-1, 1]) {
    ctx.fillStyle = PALETTE.cream;
    ctx.beginPath(); ctx.ellipse(side * 168, -30, 34, 15, side * 0.06, 0, Math.PI * 2); ctx.fill();
    drawEnvelopeMark(ctx, side * 168, -30, 30);
  }
  // Wing struts down to the floats.
  ctx.strokeStyle = '#8a3324'; ctx.lineWidth = 8;
  ctx.beginPath(); ctx.moveTo(-150, -14); ctx.lineTo(-112, 120); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(150, -14); ctx.lineTo(112, 120); ctx.stroke();

  // Cabin canopy with pilot silhouette and goggles.
  const canopy = ctx.createLinearGradient(-40, -110, 40, -30);
  canopy.addColorStop(0, '#bff3ff'); canopy.addColorStop(0.5, '#4fc3d9'); canopy.addColorStop(1, '#16697d');
  ctx.fillStyle = canopy;
  ctx.beginPath();
  ctx.moveTo(-40, -18);
  ctx.quadraticCurveTo(-44, -92, -16, -116);
  ctx.quadraticCurveTo(0, -124, 16, -116);
  ctx.quadraticCurveTo(44, -92, 40, -18);
  ctx.quadraticCurveTo(0, -4, -40, -18);
  ctx.closePath(); ctx.fill();
  ctx.strokeStyle = PALETTE.cream; ctx.lineWidth = 5; ctx.stroke();
  // pilot head + scarf
  ctx.fillStyle = '#5b3a24';
  ctx.beginPath(); ctx.arc(0, -72, 19, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f2c49b';
  ctx.beginPath(); ctx.arc(0, -66, 14, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#12303a';
  ctx.beginPath(); ctx.arc(-6, -70, 5.5, 0, Math.PI * 2); ctx.fill(); // goggle lenses
  ctx.beginPath(); ctx.arc(7, -70, 5.5, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#bff3ff';
  ctx.beginPath(); ctx.arc(-7, -72, 2, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(6, -72, 2, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.moveTo(12, -52); ctx.quadraticCurveTo(46 + Math.sin(t * 9) * 7, -40, 58, -16);
  ctx.quadraticCurveTo(34, -24, 14, -34); ctx.closePath(); ctx.fill();
  // canopy glint
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.beginPath(); ctx.ellipse(-16, -92, 9, 22, 0.35, 0, Math.PI * 2); ctx.fill();

  // Engine cowling + spinning prop blur at the nose.
  ctx.fillStyle = '#a81f16';
  ctx.beginPath(); ctx.ellipse(0, -140, 30, 20, 0, 0, Math.PI * 2); ctx.fill();
  const blur = 0.16 + plane.throttle * 0.3;
  ctx.fillStyle = `rgba(240,248,255,${blur})`;
  ctx.beginPath(); ctx.ellipse(0, -146, 104, 30, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = `rgba(255,255,255,${blur + 0.25})`; ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(0, -146, 104, 30, 0, 0, Math.PI * 2); ctx.stroke();
  for (let i = 0; i < 3; i++) {
    const a = plane.propPhase + (i * Math.PI * 2) / 3;
    ctx.strokeStyle = 'rgba(60,36,24,0.75)'; ctx.lineWidth = 11; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(0, -146);
    ctx.lineTo(Math.cos(a) * 100, -146 + Math.sin(a) * 28);
    ctx.stroke();
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath(); ctx.arc(0, -146, 13, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = PALETTE.coralDark;
  ctx.beginPath(); ctx.arc(0, -146, 6, 0, Math.PI * 2); ctx.fill();

  ctx.restore();
}

// Water spray kicked up by the floats when low or skimming.
export function drawSpray(ctx, cx, cy, size, plane, t) {
  if (plane.spray <= 0.03 && plane.alt > 26) return;
  const strength = Math.max(plane.spray, plane.alt < 26 ? (26 - plane.alt) / 26 * 0.7 : 0);
  ctx.save();
  for (const side of [-1, 1]) {
    for (let i = 0; i < 26; i++) {
      const k = ((i * 37 + Math.floor(t * 24) * 13) % 26) / 26;
      const x = cx + side * size * 0.4 + side * k * size * 0.55 + Math.sin(i * 12.9) * 14;
      const y = cy + size * 0.62 + k * size * 0.34 - Math.sin(k * Math.PI) * size * 0.16;
      const r = (3 + k * 13) * strength;
      ctx.fillStyle = `rgba(234,255,248,${0.75 * (1 - k) * strength})`;
      ctx.beginPath(); ctx.arc(x, y, Math.max(1, r), 0, Math.PI * 2); ctx.fill();
    }
  }
  ctx.restore();
}

// Cockpit nose view: cowling, prop arc and a lit instrument coaming.
export function drawCockpit(ctx, w, h, plane, t) {
  ctx.save();
  // Nose cowling sweeping in from the bottom.
  const grad = ctx.createLinearGradient(0, h * 0.55, 0, h);
  grad.addColorStop(0, '#ff6a52'); grad.addColorStop(1, '#b3241a');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(w * 0.18, h);
  ctx.quadraticCurveTo(w * 0.34, h * 0.58, w * 0.5, h * 0.55);
  ctx.quadraticCurveTo(w * 0.66, h * 0.58, w * 0.82, h);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.cream;
  ctx.beginPath();
  ctx.moveTo(w * 0.47, h); ctx.quadraticCurveTo(w * 0.49, h * 0.62, w * 0.5, h * 0.55);
  ctx.quadraticCurveTo(w * 0.51, h * 0.62, w * 0.53, h); ctx.closePath(); ctx.fill();
  // Prop blur arc.
  ctx.strokeStyle = `rgba(240,248,255,${0.2 + plane.throttle * 0.3})`;
  ctx.lineWidth = 16;
  ctx.beginPath(); ctx.ellipse(w / 2, h * 0.56, w * 0.21, h * 0.2, 0, 0, Math.PI * 2); ctx.stroke();
  // Windscreen frame posts.
  ctx.strokeStyle = '#07303c'; ctx.lineWidth = 14;
  ctx.beginPath(); ctx.moveTo(w * 0.06, h); ctx.lineTo(w * 0.2, h * 0.3); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(w * 0.94, h); ctx.lineTo(w * 0.8, h * 0.3); ctx.stroke();
  ctx.restore();
}

export { roundedRect };
