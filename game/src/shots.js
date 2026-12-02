// Emberglow Terrace — deterministic screenshot scenes (?shot=...&seed=...).
// Each scene freezes a moment of the full loop so the screenshots are real
// renders of the game's own code, not mock-ups.
import { CROPS, CROP_ORDER } from './world.js';

function setBed(world, idx, crop, stage, moisture = 70, extra = {}) {
  const p = world.planters[idx];
  p.crop = crop; p.stage = stage;
  p.growth = stage * 0.25 + 0.12;
  p.moisture = moisture;
  Object.assign(p, extra);
}

export function applyShot(world, shot) {
  world.started = true;
  if (shot === 'start') {
    // Title screen: day 1 morning, empty planters, gardener by the barrel.
    world.started = false;
    world.gardener.x = 150; world.gardener.y = 480;
    world.gardener.tx = 150; world.gardener.ty = 480;
    world.tool = 'can';
    return;
  }
  if (shot === 'plant') {
    // Day 2: first sowings — sprouts at stages 0–1, gardener planting.
    world.day = 2; world.dayTime = 8; world.phase = 'morning';
    world.coins = 26;
    setBed(world, 0, 'strawberry', 1, 80);
    setBed(world, 1, 'strawberry', 0, 75);
    setBed(world, 4, 'sunflower', 1, 70);
    setBed(world, 5, 'chili', 0, 65);
    world.gardener.x = 300; world.gardener.y = 470;
    world.gardener.tx = 300; world.gardener.ty = 470;
    world.tool = 'seeds'; world.seedSel = 'sunflower';
    world.message = 'Sunflower sown — bees will visit soon';
    world.messageT = 99;
    return;
  }
  if (shot === 'water') {
    // Day 4 afternoon: beds at every stage, gardener watering with the can,
    // a snail to swat, a bee over the sunflower.
    world.day = 4; world.dayTime = 32; world.phase = 'afternoon';
    world.coins = 74;
    world.seeds = { strawberry: 2, sunflower: 3, chili: 1, moonflower: 1 };
    setBed(world, 0, 'strawberry', 3, 60);
    setBed(world, 1, 'strawberry', 2, 40);
    setBed(world, 2, 'sunflower', 2, 55, { pollinated: true });
    setBed(world, 3, 'chili', 1, 30);
    setBed(world, 4, 'sunflower', 3, 65);
    setBed(world, 5, 'chili', 2, 48, { snail: true });
    setBed(world, 6, 'moonflower', 1, 50);
    setBed(world, 7, 'strawberry', 0, 20);
    world.basket = { strawberry: 2, sunflower: 1, chili: 0, moonflower: 0 };
    world.gardener.x = 430; world.gardener.y = 452;
    world.gardener.tx = 430; world.gardener.ty = 452;
    world.tool = 'can'; world.canWater = 58;
    world.bees = [{ x: 560, y: 250, t: 1.2, target: null }];
    world.particles = [
      { x: 452, y: 330, vy: 90, vx: 4, t: 0.1, life: 0.5, color: '#7ec8f2' },
      { x: 462, y: 336, vy: 100, vx: -3, t: 0.15, life: 0.5, color: '#7ec8f2' },
      { x: 442, y: 342, vy: 95, vx: 2, t: 0.05, life: 0.5, color: '#7ec8f2' },
      { x: 455, y: 348, vy: 110, vx: -5, t: 0.2, life: 0.5, color: '#7ec8f2' },
    ];
    world.message = 'Watering the chili — watch the snail on the next bed!';
    world.messageT = 99;
    return;
  }
  if (shot === 'dusk') {
    // Day 6 dusk: golden light, ripe beds, moonflowers blooming, full basket,
    // the cart about to pay.
    world.day = 6; world.dayTime = 52; world.phase = 'dusk';
    world.coins = 168;
    world.seeds = { strawberry: 1, sunflower: 2, chili: 2, moonflower: 1 };
    setBed(world, 0, 'strawberry', 3, 55);
    setBed(world, 1, 'sunflower', 3, 60, { pollinated: true });
    setBed(world, 2, 'chili', 3, 50);
    setBed(world, 3, 'moonflower', 3, 45);
    setBed(world, 4, 'strawberry', 2, 62);
    setBed(world, 5, 'sunflower', 2, 58);
    setBed(world, 6, 'chili', 1, 66);
    setBed(world, 7, 'moonflower', 2, 40);
    world.basket = { strawberry: 4, sunflower: 2, chili: 1, moonflower: 1 };
    world.gardener.x = 700; world.gardener.y = 470;
    world.gardener.tx = 700; world.gardener.ty = 470;
    world.tool = 'hand';
    world.bees = [{ x: 620, y: 240, t: 2.1, target: null }];
    world.message = 'Dusk! The cart buys your basket — 8 harvests ready';
    world.messageT = 99;
    return;
  }
}
