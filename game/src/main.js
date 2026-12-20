// main.js — CORAL POST game orchestration: sortie setup, mission logic for
// the five modes (mail rings, cargo drops, water landing, storm rescue, free
// flight), particles, camera lag, demo poses for screenshots, and the loop.
// Deterministic: seeded archipelago, fixed-step friendly, no network, no assets.

import { createArchipelago } from './world.js';
import { createFlightState, stepFlight } from './physics.js';
import { createWeather, stepWeather } from './weather.js';
import { createMailCircuit, checkRingPass, guideTo } from './rings.js';
import { createCargoTargets, createCargoSystem, dropBundle, stepBundles, createRescueRaft } from './cargo.js';
import { MODES, modeById, createMission, setBanner, gradeTouchdown } from './modes.js';
import { Input } from './input.js';
import { SoundEngine } from './audio.js';
import { drawScene, modeCardRects } from './render.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed') || 7);
const demo = params.get('demo') || '';

const sound = new SoundEngine();
const CONFETTI = ['#ff4b3e', '#ffb703', '#fff3d6', '#2a9d8f', '#ff8fa3', '#5fe3cf'];

const game = {
  state: 'title',
  modeId: 'circuit',
  difficulty: 1,
  world: createArchipelago(seed),
  plane: createFlightState(0, -160, 126, 0),
  rings: [],
  activeRing: 0,
  cargoTargets: createCargoTargets(),
  cargo: createCargoSystem(),
  rescue: createRescueRaft(),
  mission: createMission('circuit', 1),
  weather: createWeather('circuit', 1),
  camera: 'chase',
  t: 0,
  camLagX: 0,
  camLagY: 0,
  particles: [],
  guide: null,
  objectiveLine: '',
  warnCooldown: 0,
  refuelNoteShown: false,
};

function resetSortie(modeId) {
  const mode = modeById(modeId);
  game.modeId = modeId;
  game.world = createArchipelago(seed);
  game.rings = createMailCircuit(game.world);
  game.activeRing = 0;
  game.cargoTargets = createCargoTargets();
  game.cargo = createCargoSystem();
  if (modeId === 'storm') game.cargo.remaining = 3;
  game.rescue = createRescueRaft();
  game.mission = createMission(modeId, game.difficulty);
  game.weather = createWeather(modeId, game.difficulty);
  game.plane = createFlightState(mode.start.x, mode.start.z, mode.start.alt, mode.start.heading);
  if (modeId === 'landing') { game.plane.speed = 40; game.plane.throttle = 0.42; game.plane.pitch = -0.12; }
  game.particles = [];
  game.t = 0;
  game.camLagX = 0; game.camLagY = 0;
  game.refuelNoteShown = false;
  updateObjective();
}

function startSortie(modeId) {
  resetSortie(modeId);
  game.state = 'playing';
  setBanner(game.mission, modeById(modeId).title, 2.2);
  statusEl.textContent = `${modeById(modeId).title} started. ${modeById(modeId).blurb}`;
}

function confettiBurst(x, z, alt, count = 90) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    const sp = 12 + ((i * 37) % 30);
    game.particles.push({
      x, z, alt,
      vx: Math.cos(a) * sp, vz: Math.sin(a) * sp * 0.6,
      vy: 8 + ((i * 53) % 22),
      age: 0, life: 1.5 + ((i * 29) % 10) / 12,
      size: 2.6 + ((i * 17) % 10) / 4,
      color: CONFETTI[i % CONFETTI.length],
      confetti: true, spin: i * 1.37,
    });
  }
}

function splashParticles(x, z, count = 46) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2;
    game.particles.push({
      x, z, alt: 2,
      vx: Math.cos(a) * (8 + (i % 7) * 3), vz: Math.sin(a) * (8 + (i % 5) * 3),
      vy: 12 + ((i * 41) % 20),
      age: 0, life: 0.9 + ((i * 23) % 10) / 14,
      size: 2.2 + ((i * 13) % 8) / 3,
      color: i % 3 === 0 ? '#ffffff' : '#bff3e2',
      confetti: false, spin: 0,
    });
  }
}

function endSortie(won, title, detail) {
  if (game.state !== 'playing') return;
  game.state = won ? 'won' : 'lost';
  game.mission.result = { won, title, detail };
  if (won) {
    const timeBonus = Math.round(game.mission.timeLeft) * 5;
    if (timeBonus > 0) game.mission.score += timeBonus;
    confettiBurst(game.plane.x, game.plane.z + 60, game.plane.alt + 16, 130);
    sound.fanfare();
  } else {
    sound.thud();
  }
  statusEl.textContent = `${title}. ${detail}`;
}

function activeTarget() {
  if (game.modeId === 'circuit' || game.modeId === 'free') return game.rings[game.activeRing] || null;
  if (game.modeId === 'cargo') {
    const open = game.cargoTargets.filter((t) => !t.hit);
    if (!open.length) return null;
    return open.sort((a, b) =>
      Math.hypot(a.x - game.plane.x, a.z - game.plane.z) -
      Math.hypot(b.x - game.plane.x, b.z - game.plane.z))[0];
  }
  if (game.modeId === 'storm') return game.rescue;
  if (game.modeId === 'landing') return { x: game.world.runway.x, z: 430, alt: 10 };
  return null;
}

function updateObjective() {
  const m = game.mission;
  if (game.modeId === 'circuit') {
    game.objectiveLine = `MAIL RING ${Math.min(game.activeRing + 1, 10)} OF 10 — THREAD THE CORAL RING`;
  } else if (game.modeId === 'cargo') {
    game.objectiveLine = `DELIVERED ${game.cargo.delivered}/6 RAFTS — SPACE DROPS A BUNDLE (WIND DRIFTS IT)`;
  } else if (game.modeId === 'landing') {
    game.objectiveLine = 'FOLLOW THE GLIDEPATH HOOPS — TOUCH DOWN BETWEEN THE BUOYS, WINGS LEVEL';
  } else if (game.modeId === 'storm') {
    game.objectiveLine = 'REACH THE RESCUE RAFT — GET LOW AND DROP THE KIT WITH SPACE';
  } else {
    game.objectiveLine = 'FREE FLIGHT — RINGS ARE BONUS, WATER LANDINGS REFUEL';
  }
  const target = activeTarget();
  game.guide = target ? guideTo(game.plane, target) : null;
  return m;
}

function tryDrop() {
  if (game.state !== 'playing') return;
  if (game.modeId !== 'cargo' && game.modeId !== 'storm') {
    setBanner(game.mission, 'SPACE = BOOST ON THIS SORTIE', 1.4);
    return;
  }
  const bundle = dropBundle(game.cargo, game.plane);
  if (bundle) {
    sound.dropWhistle();
    setBanner(game.mission, game.modeId === 'storm' ? 'RESCUE KIT AWAY!' : 'MAIL BUNDLE AWAY!', 1.5);
  } else {
    setBanner(game.mission, 'NO BUNDLES LEFT', 1.5);
  }
}

function handleFlightEvent(event) {
  if (!event) return;
  const { plane, mission } = game;
  if (event.type === 'terrain') {
    splashParticles(plane.x, plane.z, 30);
    if (event.ground > 24 || plane.speed > 52) {
      endSortie(false, 'CLIPPED THE ISLAND',
        'The floats caught the hillside and the mail went for a swim. Climb earlier over high ground.');
    } else {
      plane.hull = Math.max(0, plane.hull - 38);
      plane.alt = event.ground + 26;
      plane.vspeed = 7;
      setBanner(mission, 'SCRAPED THE BEACH! HULL DAMAGED', 2.2);
      sound.thud();
      if (plane.hull <= 0) endSortie(false, 'HULL GONE', 'One scrape too many — the post boat tows you home.');
    }
  } else if (event.type === 'hard-water') {
    plane.hull = Math.max(0, plane.hull - 34);
    splashParticles(plane.x, plane.z, 80);
    sound.thud();
    if (event.vspeed < -13 || plane.hull <= 0) {
      endSortie(false, 'FLOATS TORN OFF',
        'That arrival was more crash than landing. Flare gently: slow sink, wings level, nose up a touch.');
    } else {
      setBanner(mission, 'HARD SPLASH! HULL DAMAGED', 2.2);
      plane.vspeed = 5;
      plane.alt = 14;
    }
  } else if (event.type === 'touchdown') {
    splashParticles(plane.x, plane.z, 64);
    sound.splash(true);
    if (game.modeId === 'landing') {
      const graded = gradeTouchdown(event, plane, game.world.runway);
      mission.score += graded.points;
      mission.landingGrade = graded.grade;
      if (graded.points >= 420) {
        endSortie(true, 'MAIL DELIVERED BY WATER',
          `${graded.grade}. Touchdown scored ${graded.points} — sink ${Math.abs(event.vspeed).toFixed(1)} m/s${graded.inLane ? ', dead between the buoys' : ', outside the lane but floating'}.`);
      } else {
        endSortie(false, 'ROUGH ARRIVAL',
          `${graded.grade}. Touchdown scored only ${graded.points}. Ride the hoops, bleed speed, flare at the buoys.`);
      }
    } else if (game.modeId === 'free' || game.modeId === 'circuit') {
      setBanner(mission, 'SPLASHDOWN — SKIM OR CLIMB AWAY', 1.8);
    }
  }
}

function updateMission(dt) {
  const { plane, mission } = game;
  mission.elapsed += dt;
  if (mission.bannerTimer > 0) mission.bannerTimer -= dt;
  if (mission.timeLeft > 0) {
    mission.timeLeft -= dt;
    if (mission.timeLeft <= 0 && game.modeId !== 'free') {
      endSortie(false, 'OUT OF DAYLIGHT',
        'The lagoon lamps are lit and the mail is still aboard. Fly a tighter line next sortie.');
      return;
    }
  }

  // Refuel + patch up while floating slowly on the water.
  if (plane.onWater && plane.speed < 13) {
    if (plane.fuel < 99) {
      plane.fuel = Math.min(100, plane.fuel + dt * 16);
      if (!game.refuelNoteShown) {
        setBanner(mission, 'REFUELLING AT ANCHOR…', 1.8);
        game.refuelNoteShown = true;
      }
    }
    plane.hull = Math.min(100, plane.hull + dt * 2.5);
  }
  if (plane.fuel <= 0 && plane.alt > 30 && game.modeId !== 'free') {
    setBanner(mission, 'TANKS DRY — GLIDE TO WATER!', 0.4);
  }

  // Mail rings (circuit objective, free-flight bonus).
  if (game.modeId === 'circuit' || game.modeId === 'free') {
    const hit = checkRingPass(game.rings, game.activeRing, plane);
    if (hit) {
      if (hit.centreQuality > 0.45) mission.combo += 1;
      else mission.combo = 0;
      mission.bestCombo = Math.max(mission.bestCombo, mission.combo);
      const gained = hit.points + mission.combo * 120;
      mission.score += gained;
      confettiBurst(hit.ring.x, hit.ring.z, hit.ring.alt, 90);
      sound.chime(mission.combo);
      setBanner(mission, hit.centreQuality > 0.72
        ? `DEAD CENTRE! COMBO ×${Math.max(1, mission.combo)}  +${gained}`
        : `MAIL ${hit.index + 1} THREADED  +${gained}`, 2.3);
      game.activeRing += 1;
      if (game.modeId === 'circuit' && game.activeRing >= game.rings.length) {
        endSortie(true, 'POSTMASTER OF THE LAGOON',
          `All 10 mail rings threaded in ${Math.round(mission.elapsed)} seconds. Every island gets its letters before lunch.`);
      }
    }
  }

  // Cargo bundles and splash scoring.
  const splashEvents = stepBundles(game.cargo, game.cargoTargets, game.weather, dt);
  for (const ev of splashEvents) {
    mission.score += ev.score;
    splashParticles(game.plane.x, game.plane.z, 10);
    sound.splash(ev.score >= 550);
    if (game.modeId === 'storm') {
      const d = Math.hypot(game.rescue.x - game.plane.x, game.rescue.z - game.plane.z);
      if (ev.distance < 400 || d < 260) {
        // Scored against rafts list; storm uses proximity of the splash itself.
      }
      const bundle = game.cargo.bundles[game.cargo.bundles.length - 1];
      const raftDist = bundle ? Math.hypot(bundle.x - game.rescue.x, bundle.z - game.rescue.z) : 9999;
      if (raftDist < 150) {
        mission.score += 800;
        game.rescue.reached = true;
        endSortie(true, 'RESCUE KIT DELIVERED',
          `The kit splashed ${Math.round(raftDist)} m from the raft through the squall. The crew waves you home.`);
      } else {
        setBanner(mission, `KIT MISSED BY ${Math.round(raftDist)} m — CIRCLE BACK`, 2.2);
        if (game.cargo.remaining <= 0) {
          endSortie(false, 'OUT OF RESCUE KITS', 'The raft is still signalling. Drop lower and slower, into the wind.');
        }
      }
    } else if (game.modeId === 'cargo') {
      setBanner(mission, ev.score >= 1000 ? `BULLSEYE RAFT! +${ev.score}`
        : ev.score >= 550 ? `DELIVERED TO ${ev.target ? ev.target.label : 'RAFT'}  +${ev.score}`
        : `SPLASH ${Math.round(ev.distance)} m OUT  +${ev.score}`, 2.2);
      if (game.cargo.delivered >= 5) {
        endSortie(true, 'ARCHIPELAGO SUPPLIED',
          `${game.cargo.delivered} of 6 island rafts got their mail. The lagoon post office salutes you.`);
      } else if (game.cargo.remaining <= 0 && game.cargo.bundles.every((b) => b.landed)) {
        endSortie(false, 'MAIL RUN SHORT',
          `Only ${game.cargo.delivered} of 6 rafts supplied. Lead the target and drop into the wind.`);
      }
    }
  }

  if (plane.stalled) {
    game.warnCooldown -= dt;
    if (game.warnCooldown <= 0) { sound.warning(); game.warnCooldown = 0.55; }
  }
  updateObjective();
}

function update(dt, controlsOverride = null) {
  if (game.state !== 'playing') return;
  game.t += dt;
  stepWeather(game.weather, game.t);
  const controls = controlsOverride || input.controls();
  if (!controlsOverride && game.modeId !== 'cargo' && game.modeId !== 'storm') {
    controls.boost = input.keys.has(' ');
  }
  const event = stepFlight(game.plane, controls, dt, game.weather, game.world);
  handleFlightEvent(event);
  if (game.state === 'playing') updateMission(dt);
  // Particles.
  for (const pt of game.particles) {
    pt.age += dt;
    pt.vy -= 15 * dt;
    pt.x += (pt.vx + game.weather.gustX * 0.4) * dt;
    pt.z += (pt.vz + game.weather.gustZ * 0.4) * dt;
    pt.alt = Math.max(0, pt.alt + pt.vy * dt);
  }
  game.particles = game.particles.filter((pt) => pt.age < pt.life);
  // Camera lag: the chase view trails bank and climb a beat behind.
  game.camLagX += ((-game.plane.roll * 42) - game.camLagX) * Math.min(1, dt * 3);
  game.camLagY += ((game.plane.vspeed * 1.15) - game.camLagY) * Math.min(1, dt * 2.4);
  sound.update(game.plane, true);
}

const input = new Input(canvas, (key, data) => {
  sound.ensure();
  if (key === 'click') {
    if (game.state === 'title') {
      const rects = modeCardRects(canvas.width, canvas.height);
      const hit = rects.find((r) =>
        data.x * canvas.width >= r.x && data.x * canvas.width <= r.x + r.w &&
        data.y * canvas.height >= r.y && data.y * canvas.height <= r.y + r.h);
      if (hit) startSortie(hit.mode.id);
    }
    return;
  }
  const mode = MODES.find((m) => m.key === key);
  if (mode && (game.state === 'title' || game.state === 'won' || game.state === 'lost')) {
    game.modeId = mode.id;
    resetSortie(mode.id);
    game.state = 'title';
    poseTitle();
    return;
  }
  if (key === 'enter') {
    if (game.state === 'title' || game.state === 'won' || game.state === 'lost') startSortie(game.modeId);
  } else if (key === 'escape') {
    if (game.state === 'paused' || game.state === 'help') game.state = 'playing';
    else { resetSortie(game.modeId); game.state = 'title'; poseTitle(); }
  } else if (key === 'p') {
    if (game.state === 'playing') game.state = 'paused';
    else if (game.state === 'paused') game.state = 'playing';
  } else if (key === 'h') {
    if (game.state === 'playing' || game.state === 'title') game.state = 'help';
    else if (game.state === 'help') game.state = 'playing';
  } else if (key === 'm') {
    sound.setMuted(!sound.muted);
    setBanner(game.mission, sound.muted ? 'SOUND OFF' : 'SOUND ON', 1.2);
  } else if (key === 'r') {
    if (game.state !== 'title') startSortie(game.modeId);
  } else if (key === 'c') {
    game.camera = game.camera === 'chase' ? 'cockpit' : 'chase';
  } else if (key === ' ') {
    tryDrop();
  } else if (game.state === 'title' && (key === 'arrowleft' || key === 'arrowright')) {
    game.difficulty = (game.difficulty + (key === 'arrowright' ? 1 : 2)) % 3;
    resetSortie(game.modeId);
    game.state = 'title';
    poseTitle();
  }
});

function poseTitle() {
  game.plane = createFlightState(0, -300, 128, 0);
  game.plane.roll = -0.2;
  game.plane.pitch = 0.05;
  game.plane.speed = 50;
  game.t = 2.4;
  updateObjective();
}

// Deterministic demo poses for screenshots and the headless play-test.
// A demo frame is frozen (fixed t), so renders are byte-stable per seed.
function setupDemo(name) {
  if (name === 'title') {
    resetSortie('circuit');
    game.state = 'title';
    poseTitle();
  } else if (name === 'cover') {
    startSortie('circuit');
    game.rings[0].passed = true; game.rings[1].passed = true; game.rings[2].passed = true;
    game.rings[3].x = 0; game.rings[3].z = 62; game.rings[3].alt = 124;
    game.activeRing = 3;
    game.plane = createFlightState(0, -218, 120, 0);
    game.plane.roll = 0.34; game.plane.pitch = 0.06;
    game.plane.speed = 52; game.plane.throttle = 0.78;
    game.mission.score = 2840; game.mission.combo = 3; game.mission.bestCombo = 3;
    game.mission.timeLeft = 164;
    setBanner(game.mission, 'DEAD CENTRE! COMBO ×3  +1060', 99);
    game.t = 2.4;
    updateObjective();
  } else if (name === 'landing') {
    startSortie('landing');
    game.plane = createFlightState(-72, -150, 76, 0.13);
    game.plane.roll = 0.07; game.plane.pitch = -0.15;
    game.plane.speed = 37; game.plane.throttle = 0.34; game.plane.spray = 0.8;
    game.plane.vspeed = -4.6;
    game.mission.score = 420; game.mission.timeLeft = 96;
    setBanner(game.mission, 'GLIDEPATH — BUOYS AHEAD', 99);
    game.t = 3.1;
    updateObjective();
  } else if (name === 'storm') {
    startSortie('storm');
    game.plane = createFlightState(200, 980, 150, 0.48);
    game.plane.roll = -0.42; game.plane.pitch = 0.03;
    game.plane.speed = 54; game.plane.throttle = 0.86;
    game.cargo.remaining = 2;
    game.cargo.bundles.push({
      x: 470, z: 1260, alt: 112, vx: 18, vz: 20, vy: -7, chute: 0.85, landed: false, score: 0,
    });
    game.mission.score = 1150; game.mission.timeLeft = 74;
    setBanner(game.mission, 'RESCUE RAFT AHEAD — KIT AWAY!', 99);
    game.t = 4.2;
    stepWeather(game.weather, game.t);
    updateObjective();
  } else if (name === 'cargo') {
    startSortie('cargo');
    game.plane = createFlightState(-880, 180, 150, -0.35);
    game.plane.roll = 0.26; game.plane.speed = 48;
    game.t = 2.0;
    updateObjective();
  } else if (name === 'win') {
    setupDemo('cover');
    game.state = 'won';
    game.mission.score = 8920; game.mission.bestCombo = 6; game.mission.timeLeft = 0;
    game.mission.result = {
      won: true, title: 'POSTMASTER OF THE LAGOON',
      detail: 'All 10 mail rings threaded in 148 seconds. Every island gets its letters before lunch.',
    };
    game.mission.bannerTimer = 0;
  } else if (name === 'fail') {
    setupDemo('landing');
    game.state = 'lost';
    game.mission.score = 310; game.mission.timeLeft = 0;
    game.mission.result = {
      won: false, title: 'FLOATS TORN OFF',
      detail: 'That arrival was more crash than landing. Flare gently: slow sink, wings level, nose up a touch.',
    };
    game.mission.bannerTimer = 0;
  }
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

resetSortie('circuit');
game.state = 'title';
poseTitle();
if (demo) setupDemo(demo);

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.033, (now - last) / 1000);
  last = now;
  if (!demo) {
    if (game.state === 'title') {
      game.t += dt;
      game.plane.propPhase += dt * 30;
      stepWeather(game.weather, game.t);
    }
    update(dt);
  }
  drawScene(ctx, canvas.width, canvas.height, game);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Headless play-test + demo hooks: scripted fixed-step flight, no network.
window.__coralPost = {
  game,
  start: (modeId) => startSortie(modeId),
  drop: () => tryDrop(),
  step: (seconds, controls = { pitch: 0, roll: 0, yaw: 0, throttleDelta: 0, boost: false }) => {
    const steps = Math.round(seconds * 60);
    for (let i = 0; i < steps; i++) update(1 / 60, controls);
    drawScene(ctx, canvas.width, canvas.height, game);
    return {
      state: game.state, mode: game.modeId,
      x: Math.round(game.plane.x), z: Math.round(game.plane.z),
      alt: Math.round(game.plane.alt), speed: Math.round(game.plane.speed),
      heading: Math.round(game.plane.heading * 180 / Math.PI),
      score: game.mission.score, activeRing: game.activeRing,
      bundles: game.cargo.bundles.length, delivered: game.cargo.delivered,
      result: game.mission.result,
    };
  },
  demo: (name) => { setupDemo(name); drawScene(ctx, canvas.width, canvas.height, game); },
};
