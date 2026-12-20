// physics.js — the seaplane flight model: pitch / roll / yaw, throttle and
// drag, lift and stall, wind drift, fuel burn, water skim and terrain collision.
// Units: world units are metres, altitude metres, speed metres/second shown as knots.

import { terrainHeightAt } from './world.js';

export function createFlightState(x = 0, z = -260, alt = 120, heading = 0) {
  return {
    x, z, alt, heading,          // heading radians, 0 = north, clockwise
    pitch: 0, roll: 0,           // radians, +pitch = nose up, +roll = bank right
    speed: 46, throttle: 0.72,
    vspeed: 0,                   // metres/second, + climbing
    fuel: 100, hull: 100,
    stalled: false, onWater: false, spray: 0, airborne: true,
    propPhase: 0, distance: 0,
  };
}

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

// input: { pitch, roll, yaw, throttleDelta, boost } each roughly -1..1.
export function stepFlight(plane, input, dt, weather, world) {
  // --- attitude: controls answer at every speed, but sluggishly when slow ---
  const authority = clamp(plane.speed / 46, 0.35, 1.25);
  plane.roll += (input.roll * 0.95 - plane.roll) * Math.min(1, dt * 3.2);
  plane.pitch += (input.pitch * 0.42 - plane.pitch) * Math.min(1, dt * 2.6);
  // Banked turns: roll is what really turns the plane; rudder trims it.
  plane.heading += (Math.sin(plane.roll) * 0.62 * authority + input.yaw * 0.22) * dt;
  plane.heading = ((plane.heading % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

  // --- throttle, drag, gravity along the flight path ---
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);
  const thrust = plane.throttle * 26 + (input.boost ? 10 : 0);
  const drag = 0.0062 * plane.speed * plane.speed + Math.abs(plane.roll) * 2.2;
  const gravityAlong = -Math.sin(plane.pitch) * 17;
  plane.speed = clamp(plane.speed + (thrust - drag + gravityAlong) * dt, 8, 92);

  // --- lift, stall and vertical speed ---
  const stallSpeed = 27;
  plane.stalled = plane.speed < stallSpeed && plane.alt > 4;
  const lift = clamp((plane.speed - 18) / 30, 0, 1.15);
  let targetVs = Math.sin(plane.pitch) * plane.speed * 0.82 * lift - (1 - lift) * 9;
  if (plane.stalled) targetVs -= 13; // nose drops, plane mushes down until speed returns
  plane.vspeed += (targetVs - plane.vspeed) * Math.min(1, dt * 2.4);
  plane.alt += plane.vspeed * dt;
  if (plane.alt > 7) plane.airborne = true;

  // --- horizontal motion plus wind drift ---
  const fx = Math.sin(plane.heading), fz = Math.cos(plane.heading);
  plane.x += (fx * plane.speed + weather.gustX * 0.35) * dt;
  plane.z += (fz * plane.speed + weather.gustZ * 0.35) * dt;
  plane.distance += plane.speed * dt;
  plane.propPhase += dt * (6 + plane.throttle * 46);

  // Soft world edge: a gentle turn back toward the archipelago.
  const range = Math.hypot(plane.x, plane.z - 700);
  if (range > 2400) {
    const home = Math.atan2(-plane.x, 700 - plane.z);
    let diff = home - plane.heading;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    plane.heading += clamp(diff, -0.5, 0.5) * dt;
  }

  // --- fuel: a sortie is a budget, full throttle drinks it ---
  plane.fuel = Math.max(0, plane.fuel - dt * (0.22 + plane.throttle * 0.85));
  if (plane.fuel <= 0) plane.throttle = Math.min(plane.throttle, 0.08);

  // --- water and terrain contact ---
  const ground = terrainHeightAt(world, plane.x, plane.z);
  const wasAirborne = plane.airborne;
  if (plane.alt <= ground + 1.5) plane.airborne = false;
  plane.onWater = false;
  plane.spray = 0;
  let event = null;
  if (plane.alt <= ground + 1.5) {
    if (ground > 6) {
      event = { type: 'terrain', ground };
      plane.alt = ground + 1.5;
    } else {
      // Water contact: gentle + slow = skim / landing, hard or fast = damage.
      plane.alt = 1.5;
      plane.onWater = true;
      plane.spray = clamp(plane.speed / 60, 0.2, 1.4);
      if (plane.vspeed < -7.5 || Math.abs(plane.roll) > 0.55) {
        event = { type: 'hard-water', vspeed: plane.vspeed, roll: plane.roll };
      } else if (wasAirborne && plane.vspeed < -0.7) {
        // First contact after flight: even a greased -1 m/s arrival counts.
        event = { type: 'touchdown', vspeed: plane.vspeed, speed: plane.speed, roll: plane.roll };
      }
      plane.vspeed = Math.max(plane.vspeed, 0);
      plane.pitch += (0.03 - plane.pitch) * Math.min(1, dt * 3);
      plane.roll += (0 - plane.roll) * Math.min(1, dt * 3);
      // Water drag: floats bite, so a landing run slows the plane down.
      plane.speed = Math.max(0, plane.speed - dt * (plane.throttle > 0.6 ? 2 : 11));
    }
  }
  if (plane.alt > 620) { plane.alt = 620; plane.vspeed = Math.min(plane.vspeed, 0); }
  return event;
}

export const knots = (plane) => Math.round(plane.speed * 1.94);
export const feet = (plane) => Math.round(plane.alt * 3.281);
export const headingDeg = (plane) => Math.round((plane.heading * 180 / Math.PI) % 360);
