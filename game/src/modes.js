// modes.js — the five sorties: Mail Circuit, Cargo Drop, Water Landing,
// Storm Rescue and Free Flight. Each mode sets the start, the clock, the
// objective line and what winning looks like; main.js runs the mission logic.

import { DIFFICULTIES } from './weather.js';

export const MODES = [
  {
    id: 'circuit', key: '1', title: 'MAIL CIRCUIT',
    blurb: 'Thread 10 coral mail rings in order. Centre hits build combo.',
    start: { x: 0, z: -320, alt: 122, heading: 0 }, time: 210,
  },
  {
    id: 'cargo', key: '2', title: 'CARGO DROP',
    blurb: 'Drop bundles (SPACE) on 6 rafts. Mind wind drift.',
    start: { x: -240, z: -60, alt: 170, heading: -0.5 }, time: 240,
  },
  {
    id: 'landing', key: '3', title: 'WATER LANDING',
    blurb: 'Ride the glidepath between buoys onto the water runway.',
    start: { x: -40, z: -680, alt: 132, heading: -0.03 }, time: 150,
  },
  {
    id: 'storm', key: '4', title: 'STORM RESCUE',
    blurb: 'Fight gusts to a signalling raft. Drop the rescue kit.',
    start: { x: 120, z: 240, alt: 190, heading: 0.7 }, time: 150,
  },
  {
    id: 'free', key: '5', title: 'FREE FLIGHT',
    blurb: 'No clock. Skim the lagoon, buzz the lighthouse, splash down.',
    start: { x: -520, z: -180, alt: 140, heading: 0.8 }, time: 0,
  },
];

export function modeById(id) {
  return MODES.find((m) => m.id === id) || MODES[0];
}

export function createMission(modeId, difficulty) {
  const mode = modeById(modeId);
  const diff = DIFFICULTIES[difficulty] || DIFFICULTIES[1];
  return {
    mode, difficulty,
    timeLeft: mode.time ? mode.time + diff.timeBonus : 0,
    elapsed: 0, score: 0, combo: 0, bestCombo: 0,
    objective: mode.blurb,
    banner: '', bannerTimer: 0,
    result: null, // { won, title, detail }
    landingGrade: '',
  };
}

export function setBanner(mission, text, seconds = 2.4) {
  mission.banner = text;
  mission.bannerTimer = seconds;
}

// Grade a water touchdown: sink rate, speed, wings level and staying in the lane.
export function gradeTouchdown(event, plane, runway) {
  const inLane = Math.abs(plane.x - runway.x) < runway.halfWidth
    && plane.z > runway.z0 - 60 && plane.z < runway.z1 + 120;
  const sink = Math.abs(event.vspeed);
  let points = 1000 - sink * 90 - Math.abs(event.roll) * 500 - Math.max(0, event.speed - 34) * 14;
  if (!inLane) points -= 450;
  points = Math.max(60, Math.round(points));
  const grade = points >= 880 ? 'GREASED IT — POSTMASTER PERFECT'
    : points >= 680 ? 'SMOOTH SPLASHDOWN'
    : points >= 420 ? 'FIRM BUT FLOATING'
    : 'BOUNCED IN — THE MAIL IS DAMP';
  return { points, grade, inLane };
}
