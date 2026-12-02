// Emberglow Terrace — season and garden data.
// A rooftop terrace garden above the city at golden hour. Ten late-summer days,
// twelve terracotta planters, four crops with four growth stages each.
export const SEASON_DAYS = 10;
export const GOAL_COINS = 250;
export const DAY_SECONDS = 60;
export const COLS = 4;
export const ROWS = 3;

export const CROPS = {
  strawberry: {
    name: 'Strawberry', emoji: '🍓', seedCost: 4, sell: 9,
    growNeed: 2, waterNeed: 55, desc: 'Quick and sweet',
  },
  sunflower: {
    name: 'Sunflower', emoji: '🌻', seedCost: 6, sell: 15,
    growNeed: 3, waterNeed: 60, desc: 'Bees love it — pollinated blooms pay +3',
  },
  chili: {
    name: 'Chili', emoji: '🌶️', seedCost: 8, sell: 20,
    growNeed: 3, waterNeed: 50, desc: 'Slow burn, good money',
  },
  moonflower: {
    name: 'Moonflower', emoji: '🌙', seedCost: 10, sell: 30,
    growNeed: 4, waterNeed: 45, desc: 'Only grows at dusk — worth the wait',
  },
};
export const CROP_ORDER = ['strawberry', 'sunflower', 'chili', 'moonflower'];

// Fixed weather script for the season (seeded, shown on the calendar).
// sunny dries beds fast, cloudy is gentle, rain waters every bed for free.
export const WEATHER = [
  'sunny', 'sunny', 'cloudy', 'rain', 'sunny',
  'cloudy', 'rain', 'sunny', 'cloudy', 'sunny',
];
export const WEATHER_LABEL = {
  sunny: '☀️ Sunny', cloudy: '☁️ Cloudy', rain: '🌧️ Rain',
};

// Deterministic pseudo-random generator (mulberry32).
export function rng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function newWorld(seed = 7) {
  const rand = rng(seed);
  const planters = [];
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      planters.push({
        row: r, col: c, crop: null, stage: 0, growth: 0,
        moisture: 35 + rand() * 20, wilted: false, snail: false,
        pollinated: false, dryTime: 0,
      });
    }
  }
  return {
    seed,
    day: 1,
    dayTime: 0, // seconds into the current day
    coins: 30,
    seeds: { strawberry: 4, sunflower: 2, chili: 0, moonflower: 0 },
    basket: { strawberry: 0, sunflower: 0, chili: 0, moonflower: 0 },
    compost: 0,
    planters,
    canWater: 100,
    tool: 'seeds', // seeds | can | hand | trowel
    seedSel: 'strawberry',
    gardener: { x: 480, y: 470, tx: 480, ty: 470, dir: 1, moving: false },
    bees: [],
    rain: [],
    particles: [],
    floaters: [],
    phase: 'morning',
    weather: WEATHER[0],
    started: false,
    over: false,
    won: false,
    paused: false,
    muted: false,
    dayEarned: 0,
    harvestedTotal: 0,
    message: '',
    messageT: 0,
  };
}

export function phaseOf(dayTime) {
  if (dayTime < 20) return 'morning';
  if (dayTime < 45) return 'afternoon';
  return 'dusk';
}

export function weatherOf(day) {
  return WEATHER[(day - 1) % SEASON_DAYS];
}
