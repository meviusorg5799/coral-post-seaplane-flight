// weather.js — wind, gusts and storm state per mode and difficulty.
// Wind is a real force in physics.js and cargo.js: it drifts the plane and
// bends falling mail bundles, so the pilot must crab into it on approaches.

export const DIFFICULTIES = [
  { name: 'CALM MORNING', wind: 2, gust: 0.4, timeBonus: 30 },
  { name: 'TRADE WIND', wind: 6, gust: 1.6, timeBonus: 0 },
  { name: 'SQUALL LINE', wind: 11, gust: 3.6, timeBonus: -20 },
];

export function createWeather(mode, difficulty) {
  const d = DIFFICULTIES[difficulty] || DIFFICULTIES[1];
  const storm = mode === 'storm';
  return {
    storm,
    windDir: 2.35, // blowing from the south-west, across the mail circuit
    windSpeed: d.wind + (storm ? 9 : 0),
    gustAmp: d.gust + (storm ? 4.5 : 0),
    rain: storm ? 1 : 0,
    cloudDark: storm ? 0.75 : 0,
    gustNow: 0,
    gustX: 0,
    gustZ: 0,
  };
}

// Advance gust noise deterministically from elapsed time (no Math.random in play).
export function stepWeather(weather, t) {
  const g = Math.sin(t * 0.9) * 0.55 + Math.sin(t * 2.37 + 1.7) * 0.3 + Math.sin(t * 5.1) * 0.15;
  weather.gustNow = g * weather.gustAmp;
  const dir = weather.windDir + Math.sin(t * 0.23) * 0.35;
  const total = weather.windSpeed + weather.gustNow;
  weather.gustX = Math.sin(dir) * total;
  weather.gustZ = Math.cos(dir) * total;
  return weather;
}

export function windLabel(weather) {
  const knots = Math.round((weather.windSpeed + weather.gustNow) * 1.94);
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = ((Math.round(weather.windDir / (Math.PI / 4)) % 8) + 8) % 8;
  return `${dirs[idx]} ${Math.max(0, knots)} kt`;
}
