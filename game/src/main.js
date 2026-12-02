// Emberglow Terrace — a rooftop gardening game.
// Plain canvas 2D + DOM HUD, no libraries, no network. Keyboard + mouse.
// Loop: sow → water → grow (bees help sunflowers, snails nibble, moonflowers
// wake at dusk) → harvest → the dusk cart buys your basket → 250 coins in
// 10 days and the terrace names you its Keeper.
import {
  SEASON_DAYS, GOAL_COINS, DAY_SECONDS, COLS, ROWS,
  CROPS, CROP_ORDER, WEATHER_LABEL, rng, newWorld, phaseOf, weatherOf,
} from './world.js';
import { sfx, setMuted, ensureAudio } from './audio.js';
import { applyShot } from './shots.js';

const W = 960, H = 600;
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

// Planter geometry: 4 cols x 3 rows, centred on the terrace floor.
const BED_W = 148, BED_H = 74, GAP_X = 22, GAP_Y = 16;
const GRID_X = (W - (COLS * BED_W + (COLS - 1) * GAP_X)) / 2;
const GRID_Y = 208;
const BARREL = { x: 40, y: 300, w: 74, h: 96 };
const CART = { x: 836, y: 286, w: 92, h: 110 };

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const world = newWorld(Number(params.get('seed') || 7));
world.weather = weatherOf(world.day);
world.started = !SHOT || SHOT === 'start' ? !!SHOT : true;
if (SHOT) applyShot(world, SHOT);

const keys = {};
let mouse = { x: 0, y: 0 };
let last = performance.now();
let elapsed = 0;

// ---------- helpers ----------
function bedRect(p) {
  return {
    x: GRID_X + p.col * (BED_W + GAP_X),
    y: GRID_Y + p.row * (BED_H + GAP_Y),
    w: BED_W, h: BED_H,
  };
}
function bedCenter(p) {
  const r = bedRect(p);
  return { x: r.x + r.w / 2, y: r.y + r.h / 2 + 6 };
}
function nearestBed(x, y) {
  let best = null, bd = 1e9;
  for (const p of world.planters) {
    const c = bedCenter(p);
    const d = (c.x - x) ** 2 + (c.y - y) ** 2;
    if (d < bd) { bd = d; best = p; }
  }
  return bd < 90 * 90 ? best : null;
}
function say(msg) { world.message = msg; world.messageT = 3; }
function floater(x, y, text, color = '#ffd968') {
  world.floaters.push({ x, y, text, color, t: 0 });
}
function cropValue(p) {
  const c = CROPS[p.crop];
  return c.sell + (p.pollinated ? 3 : 0);
}

// ---------- actions ----------
function plantAt(p) {
  if (p.crop || p.wilted) return false;
  const seed = world.seedSel;
  if ((world.seeds[seed] || 0) <= 0) { say(`No ${CROPS[seed].name} seeds — buy at the cart (B)`); sfx.bad(); return false; }
  world.seeds[seed]--;
  p.crop = seed; p.stage = 0; p.growth = 0; p.moisture = 55; p.dryTime = 0;
  sfx.plant();
  const c = bedCenter(p);
  floater(c.x, c.y - 20, `🌱 ${CROPS[seed].name}`, '#bfe8a0');
  return true;
}
function waterAt(p) {
  if (world.canWater <= 0) { say('Can is empty — refill at the rain barrel (F)'); sfx.bad(); return false; }
  if (!p.crop || p.wilted) return false;
  world.canWater = Math.max(0, world.canWater - 14);
  p.moisture = Math.min(100, p.moisture + 45);
  p.dryTime = 0;
  sfx.water();
  const c = bedCenter(p);
  for (let i = 0; i < 5; i++) {
    world.particles.push({
      x: c.x - 20 + Math.random() * 40, y: c.y - 34, vy: 90 + Math.random() * 60,
      vx: (Math.random() - 0.5) * 20, t: 0, life: 0.5, color: '#7ec8f2',
    });
  }
  return true;
}
function harvestAt(p) {
  if (!p.crop || p.stage < 3 || p.wilted) return false;
  const val = cropValue(p);
  world.basket[p.crop]++;
  world.harvestedTotal++;
  const name = CROPS[p.crop].name;
  const c = bedCenter(p);
  floater(c.x, c.y - 22, `+1 ${name}${p.pollinated ? ' 🐝' : ''}`, '#ffd968');
  p.crop = null; p.stage = 0; p.growth = 0; p.moisture = 40; p.pollinated = false; p.snail = false;
  sfx.harvest();
  return true;
}
function swatAt(p) {
  if (!p.snail) return false;
  p.snail = false;
  sfx.swat();
  const c = bedCenter(p);
  floater(c.x, c.y - 22, '💥 snail gone!', '#ffb3a0');
  return true;
}
function clearAt(p) {
  if (!p.wilted) return false;
  p.wilted = false; p.crop = null; p.stage = 0; p.growth = 0;
  world.compost++;
  sfx.swat();
  const c = bedCenter(p);
  floater(c.x, c.y - 22, '🍂 → compost', '#d8c9a0');
  return true;
}
function useToolOn(p) {
  if (!p) return;
  if (world.tool === 'seeds') plantAt(p);
  else if (world.tool === 'can') waterAt(p);
  else if (world.tool === 'hand') { if (!swatAt(p)) harvestAt(p); }
  else if (world.tool === 'trowel') clearAt(p);
}
function buySeed() {
  const seed = world.seedSel;
  const cost = CROPS[seed].seedCost;
  if (world.coins < cost) { say(`Need ${cost} coins for ${CROPS[seed].name} seeds`); sfx.bad(); return; }
  world.coins -= cost;
  world.seeds[seed]++;
  sfx.buy();
  floater(CART.x + 40, CART.y - 8, `+1 ${CROPS[seed].name} seed`, '#bfe8a0');
  say(`Bought 1 ${CROPS[seed].name} seed for ${cost} coins`);
}
function refillCan() {
  if (world.canWater >= 100) { say('Can is already full'); return; }
  world.canWater = 100;
  sfx.refill();
  floater(BARREL.x + 37, BARREL.y - 8, '💧 can refilled', '#7ec8f2');
}

// ---------- simulation ----------
function endDay() {
  // The dusk cart buys the whole basket.
  let earned = 0, sold = 0;
  for (const k of CROP_ORDER) {
    earned += world.basket[k] * CROPS[k].sell;
    sold += world.basket[k];
    world.basket[k] = 0;
  }
  world.coins += earned;
  world.dayEarned = earned;
  if (earned > 0) sfx.coin();
  if (world.day >= SEASON_DAYS) {
    world.over = true;
    world.won = world.coins >= GOAL_COINS;
    if (world.won) sfx.win();
    return;
  }
  world.day++;
  world.dayTime = 0;
  world.weather = weatherOf(world.day);
  world.phase = 'morning';
  say(earned > 0
    ? `Dusk cart paid ${earned} coins for ${sold} harvest${sold === 1 ? '' : 's'} — Day ${world.day}`
    : `Nothing to sell — Day ${world.day}. Sow something!`);
}

function step(dt) {
  if (!world.started || world.over || world.paused) return;
  world.dayTime += dt;
  world.phase = phaseOf(world.dayTime);
  const w = world.weather;
  const dryRate = w === 'sunny' ? 7 : w === 'cloudy' ? 4 : 0;
  if (w === 'rain' && Math.random() < dt * 6) {
    world.rain.push({ x: Math.random() * W, y: -10, vy: 320 + Math.random() * 120, t: 0 });
  }
  // Bees drift in when a sunflower is growing.
  const sunflowers = world.planters.filter(p => p.crop === 'sunflower' && p.stage < 3);
  if (sunflowers.length && world.bees.length < 3 && Math.random() < dt * 0.25) {
    world.bees.push({ x: Math.random() * W, y: 120 + Math.random() * 80, t: Math.random() * 6, target: null });
  }
  for (const b of world.bees) {
    b.t += dt;
    b.x += Math.sin(b.t * 2.2) * 34 * dt;
    b.y += Math.cos(b.t * 1.7) * 18 * dt;
    const near = sunflowers.find(p => {
      const c = bedCenter(p);
      return Math.hypot(c.x - b.x, c.y - b.y) < 60;
    });
    if (near && !near.pollinated && Math.random() < dt * 0.5) {
      near.pollinated = true;
      sfx.bee();
      const c = bedCenter(near);
      floater(c.x, c.y - 22, '🐝 pollinated! +3 coins', '#ffe9a0');
    }
  }
  world.bees = world.bees.filter(b => b.t < 14);
  // Snails creep in on growing crops.
  if (Math.random() < dt * 0.05) {
    const growing = world.planters.filter(p => p.crop && p.stage < 3 && !p.snail && !p.wilted);
    if (growing.length) growing[Math.floor(Math.random() * growing.length)].snail = true;
  }
  for (const p of world.planters) {
    if (!p.crop || p.wilted) continue;
    // Rain waters everything for free.
    if (w === 'rain') p.moisture = Math.min(100, p.moisture + 22 * dt);
    else p.moisture = Math.max(0, p.moisture - dryRate * dt);
    if (p.moisture <= 0) {
      p.dryTime += dt;
      if (p.dryTime > 9) {
        p.wilted = true;
        const c = bedCenter(p);
        floater(c.x, c.y - 22, '🥀 wilted!', '#c9a0a0');
        continue;
      }
    } else p.dryTime = 0;
    if (p.snail) p.growth = Math.max(0, p.growth - 0.02 * dt);
    // Moonflowers only grow at dusk; everything else grows whenever moist.
    const canGrow = p.crop === 'moonflower' ? world.phase === 'dusk' : true;
    if (canGrow && p.moisture > 0) {
      const boost = p.pollinated ? 1.5 : 1;
      p.growth += (dt / CROPS[p.crop].growNeed) * 0.09 * boost;
      if (p.growth >= (p.stage + 1) * 0.25 && p.stage < 3) {
        p.stage++;
        if (p.stage === 3) {
          const c = bedCenter(p);
          floater(c.x, c.y - 22, `${CROPS[p.crop].emoji} ripe!`, '#ffd968');
          sfx.harvest();
        }
      }
    }
  }
  // Gardener walks toward the click target.
  const g = world.gardener;
  const dx = g.tx - g.x, dy = g.ty - g.y;
  const dist = Math.hypot(dx, dy);
  if (dist > 4) {
    const sp = 190 * dt;
    g.x += (dx / dist) * Math.min(sp, dist);
    g.y += (dy / dist) * Math.min(sp, dist);
    g.dir = dx >= 0 ? 1 : -1;
    g.moving = true;
  } else g.moving = false;
  // Particles / floaters / rain.
  for (const pt of world.particles) { pt.t += dt; pt.y += pt.vy * dt; pt.x += pt.vx * dt; }
  world.particles = world.particles.filter(pt => pt.t < pt.life);
  for (const f of world.floaters) { f.t += dt; f.y -= 26 * dt; }
  world.floaters = world.floaters.filter(f => f.t < 1.6);
  for (const r of world.rain) { r.y += r.vy * dt; r.x += 22 * dt; }
  world.rain = world.rain.filter(r => r.y < H + 12);
  if (world.messageT > 0) world.messageT -= dt;
  if (world.dayTime >= DAY_SECONDS) endDay();
}

// ---------- drawing ----------
function roundRect(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawSky() {
  const dusk = world.phase === 'dusk';
  const g = ctx.createLinearGradient(0, 0, 0, 240);
  if (dusk) { g.addColorStop(0, '#2b1e4a'); g.addColorStop(0.55, '#7a3b5e'); g.addColorStop(1, '#e08a4c'); }
  else if (world.phase === 'afternoon') { g.addColorStop(0, '#7fb2d9'); g.addColorStop(1, '#f6c98a'); }
  else { g.addColorStop(0, '#8fc3e8'); g.addColorStop(1, '#ffe3a3'); }
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, 240);
  // Sun / moon.
  const sx = dusk ? 800 : 130, sy = dusk ? 66 : 58;
  ctx.fillStyle = dusk ? '#f4ead2' : '#ffd968';
  ctx.beginPath(); ctx.arc(sx, sy, dusk ? 24 : 30, 0, Math.PI * 2); ctx.fill();
  if (dusk) {
    ctx.fillStyle = 'rgba(244,234,210,.25)';
    ctx.beginPath(); ctx.arc(sx, sy, 40, 0, Math.PI * 2); ctx.fill();
  }
  // City skyline silhouette.
  ctx.fillStyle = dusk ? '#241a38' : '#5a7ba6';
  const rand = rng(99);
  let x = 0;
  while (x < W) {
    const bw = 34 + rand() * 46, bh = 40 + rand() * 90;
    ctx.fillRect(x, 240 - bh, bw, bh);
    if (rand() > 0.6) ctx.fillRect(x + bw * 0.3, 240 - bh - 16, 8, 16);
    x += bw + 4;
  }
  // Lit windows at dusk.
  if (dusk) {
    ctx.fillStyle = '#ffd968';
    const r2 = rng(7);
    for (let i = 0; i < 46; i++) {
      ctx.globalAlpha = 0.5 + r2() * 0.5;
      ctx.fillRect(10 + r2() * (W - 20), 130 + r2() * 100, 5, 7);
    }
    ctx.globalAlpha = 1;
  }
  // String lights across the terrace.
  ctx.strokeStyle = '#3a2c22';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 96); ctx.quadraticCurveTo(W / 2, 132, W, 92); ctx.stroke();
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const lx = t * W;
    const ly = (1 - t) * (1 - t) * 96 + 2 * (1 - t) * t * 132 + t * t * 92 + 8;
    const on = dusk || i % 3 === 0;
    ctx.fillStyle = on ? (dusk ? '#ffe9a0' : '#ffd968') : '#8a7a5a';
    ctx.beginPath(); ctx.arc(lx, ly, 4, 0, Math.PI * 2); ctx.fill();
    if (dusk) {
      ctx.fillStyle = 'rgba(255,233,160,.25)';
      ctx.beginPath(); ctx.arc(lx, ly, 9, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawTerrace() {
  // Wooden terrace floor.
  ctx.fillStyle = '#7a5233';
  ctx.fillRect(0, 240, W, H - 240);
  ctx.fillStyle = '#8a5f3c';
  for (let y = 248; y < H; y += 26) ctx.fillRect(0, y, W, 12);
  ctx.fillStyle = 'rgba(0,0,0,.18)';
  for (let y = 260; y < H; y += 26) ctx.fillRect(0, y, W, 2);
  // Rug under the beds.
  ctx.fillStyle = '#a34d3f';
  roundRect(GRID_X - 26, GRID_Y - 18, COLS * BED_W + (COLS - 1) * GAP_X + 52, ROWS * BED_H + (ROWS - 1) * GAP_Y + 40, 14);
  ctx.fill();
  ctx.strokeStyle = '#e8b64c';
  ctx.lineWidth = 3;
  roundRect(GRID_X - 20, GRID_Y - 12, COLS * BED_W + (COLS - 1) * GAP_X + 40, ROWS * BED_H + (ROWS - 1) * GAP_Y + 28, 10);
  ctx.stroke();
}

function drawCrop(p, cx, cy) {
  const c = CROPS[p.crop];
  const s = p.stage;
  ctx.save();
  ctx.translate(cx, cy);
  if (p.crop === 'strawberry') {
    ctx.strokeStyle = '#2f7a33'; ctx.lineWidth = 3;
    const hgt = [6, 14, 22, 26][s];
    for (const dx of [-8, 0, 8]) {
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.quadraticCurveTo(dx, -hgt / 2, dx * 1.2, -hgt); ctx.stroke();
    }
    if (s >= 2) {
      ctx.fillStyle = '#e33f4e';
      for (const [bx, by] of [[-10, 2], [8, -2], [0, 6]]) {
        ctx.beginPath(); ctx.arc(bx, by, s === 3 ? 7 : 5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#2f7a33';
        ctx.beginPath(); ctx.moveTo(bx - 4, by - 5); ctx.lineTo(bx, by - 9); ctx.lineTo(bx + 4, by - 5); ctx.fill();
        ctx.fillStyle = '#e33f4e';
      }
    }
  } else if (p.crop === 'sunflower') {
    const hgt = [8, 18, 30, 40][s];
    ctx.strokeStyle = '#2f7a33'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.lineTo(0, 10 - hgt); ctx.stroke();
    ctx.fillStyle = '#3f9e4d';
    ctx.beginPath(); ctx.ellipse(-9, -hgt * 0.5, 9, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(9, -hgt * 0.7, 9, 4, 0.5, 0, Math.PI * 2); ctx.fill();
    if (s >= 1) {
      const r = 8 + s * 3;
      ctx.fillStyle = '#ffcf3f';
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2;
        ctx.beginPath(); ctx.arc(Math.cos(a) * (r + 3), -hgt + Math.sin(a) * (r + 3), 4, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#6b4a1f';
      ctx.beginPath(); ctx.arc(0, -hgt, r, 0, Math.PI * 2); ctx.fill();
    }
  } else if (p.crop === 'chili') {
    const hgt = [8, 16, 26, 32][s];
    ctx.strokeStyle = '#2f7a33'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(-8, -hgt / 2, -4, -hgt); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(8, -hgt / 2, 6, -hgt); ctx.stroke();
    if (s >= 2) {
      ctx.fillStyle = s === 3 ? '#d42a1e' : '#7fae3f';
      for (const [bx, by, rot] of [[-12, -4, 0.5], [10, -8, -0.4], [0, -14, 0.1]]) {
        ctx.save(); ctx.translate(bx, by); ctx.rotate(rot);
        ctx.beginPath(); ctx.ellipse(0, 0, 4, 9, 0, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
      }
    }
  } else if (p.crop === 'moonflower') {
    const hgt = [6, 14, 24, 34][s];
    ctx.strokeStyle = '#3a6b4a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(0, 10); ctx.quadraticCurveTo(6, -hgt / 2, 0, -hgt); ctx.stroke();
    if (s >= 2) {
      ctx.fillStyle = s === 3 ? '#f4ead2' : '#c9b8e8';
      for (const [bx, by] of [[-6, -hgt + 4], [7, -hgt - 2], [0, -hgt - 8]]) {
        for (let i = 0; i < 5; i++) {
          const a = (i / 5) * Math.PI * 2;
          ctx.beginPath(); ctx.ellipse(bx + Math.cos(a) * 5, by + Math.sin(a) * 5, 4, 2.5, a, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#ffd968';
        ctx.beginPath(); ctx.arc(bx, by, 2.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = s === 3 ? '#f4ead2' : '#c9b8e8';
      }
      if (s === 3) {
        ctx.fillStyle = 'rgba(244,234,210,.3)';
        ctx.beginPath(); ctx.arc(0, -hgt, 18, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  ctx.restore();
  if (p.pollinated) {
    ctx.font = '13px sans-serif';
    ctx.fillText('🐝', cx + 44, cy - 26);
  }
}

function drawPlanters() {
  for (const p of world.planters) {
    const r = bedRect(p);
    // Terracotta planter.
    ctx.fillStyle = '#b45a32';
    roundRect(r.x - 4, r.y - 4, r.w + 8, r.h + 8, 8);
    ctx.fill();
    ctx.fillStyle = '#c96f42';
    roundRect(r.x - 4, r.y - 4, r.w + 8, 14, 8);
    ctx.fill();
    // Soil.
    ctx.fillStyle = p.wilted ? '#8a6a4a' : (p.moisture > 45 ? '#4a3220' : '#6b4a2c');
    roundRect(r.x + 2, r.y + 8, r.w - 4, r.h - 12, 6);
    ctx.fill();
    // Moisture sheen.
    if (p.moisture > 45 && p.crop) {
      ctx.fillStyle = 'rgba(126,200,242,.25)';
      roundRect(r.x + 2, r.y + 8, r.w - 4, 10, 6);
      ctx.fill();
    }
    const c = bedCenter(p);
    if (p.wilted) {
      ctx.font = '26px sans-serif';
      ctx.fillText('🥀', c.x - 13, c.y + 8);
    } else if (p.crop) {
      drawCrop(p, c.x, c.y + 12);
      if (p.stage === 3) {
        ctx.fillStyle = '#ffd968';
        roundRect(r.x + r.w - 54, r.y + 6, 50, 15, 7);
        ctx.fill();
        ctx.fillStyle = '#3a2c22';
        ctx.font = 'bold 10px sans-serif';
        ctx.fillText('★ RIPE', r.x + r.w - 49, r.y + 17);
      } else if (p.moisture <= 25) {
        ctx.font = '15px sans-serif';
        ctx.fillText('💧', c.x + 52, r.y + 22);
      }
    } else {
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.font = '12px sans-serif';
      ctx.fillText('empty planter', c.x - 38, c.y + 4);
    }
    // Growth pips.
    if (p.crop && !p.wilted) {
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = i <= p.stage ? '#8fbf5a' : 'rgba(255,255,255,.25)';
        ctx.beginPath(); ctx.arc(r.x + 14 + i * 11, r.y + r.h - 6, 3.5, 0, Math.PI * 2); ctx.fill();
      }
    }
    // Snail.
    if (p.snail) {
      ctx.font = '20px sans-serif';
      ctx.fillText('🐌', c.x + 34, c.y - 8);
    }
  }
}

function drawBarrelAndCart() {
  // Rain barrel (left) — refill the can here.
  ctx.fillStyle = '#5a6b7a';
  roundRect(BARREL.x, BARREL.y, BARREL.w, BARREL.h, 10); ctx.fill();
  ctx.fillStyle = '#70869a';
  roundRect(BARREL.x, BARREL.y, BARREL.w, 16, 10); ctx.fill();
  ctx.fillStyle = '#2c3a46';
  ctx.fillRect(BARREL.x, BARREL.y + 34, BARREL.w, 4);
  ctx.fillRect(BARREL.x, BARREL.y + 62, BARREL.w, 4);
  ctx.font = '22px sans-serif';
  ctx.fillText('🛢️', BARREL.x + 24, BARREL.y + 30);
  ctx.fillStyle = '#f3eeda';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('RAIN BARREL', BARREL.x + 2, BARREL.y + BARREL.h + 14);
  ctx.fillText('refill can (F)', BARREL.x + 6, BARREL.y + BARREL.h + 27);
  // Dusk cart (right) — buy seeds, sells your basket at dusk.
  ctx.fillStyle = '#8a5a2e';
  ctx.fillRect(CART.x + 6, CART.y + 46, 80, 44);
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.moveTo(CART.x, CART.y + 50); ctx.lineTo(CART.x + 92, CART.y + 50);
  ctx.lineTo(CART.x + 84, CART.y + 22); ctx.lineTo(CART.x + 8, CART.y + 22); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#a34d3f';
  ctx.beginPath(); ctx.moveTo(CART.x, CART.y + 50); ctx.lineTo(CART.x + 92, CART.y + 50);
  ctx.lineTo(CART.x + 88, CART.y + 36); ctx.lineTo(CART.x + 4, CART.y + 36); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#3a2c22';
  ctx.beginPath(); ctx.arc(CART.x + 22, CART.y + 96, 10, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(CART.x + 70, CART.y + 96, 10, 0, Math.PI * 2); ctx.fill();
  ctx.font = '20px sans-serif';
  ctx.fillText('🍓🌻', CART.x + 22, CART.y + 42);
  ctx.fillStyle = '#f3eeda';
  ctx.font = 'bold 10px sans-serif';
  ctx.fillText('DUSK CART', CART.x + 18, CART.y + CART.h + 2);
  ctx.fillText('buy seeds (B)', CART.x + 10, CART.y + CART.h + 15);
}

function drawGardener() {
  const g = world.gardener;
  const bob = g.moving ? Math.sin(elapsed * 14) * 2 : 0;
  ctx.save();
  ctx.translate(g.x, g.y + bob);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,.3)';
  ctx.beginPath(); ctx.ellipse(0, 26 - bob, 18, 5, 0, 0, Math.PI * 2); ctx.fill();
  // Body (apron) + head + straw hat.
  ctx.fillStyle = '#4a7a5a';
  roundRect(-11, -2, 22, 26, 8); ctx.fill();
  ctx.fillStyle = '#f2c89b';
  ctx.beginPath(); ctx.arc(0, -10, 9, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.ellipse(0, -14, 14, 4, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-7, -24, 14, 9);
  // Watering can in hand when selected.
  if (world.tool === 'can') {
    const cx = g.dir * 18;
    ctx.fillStyle = '#5a8a9a';
    roundRect(cx - 9, -2, 18, 12, 4); ctx.fill();
    ctx.strokeStyle = '#5a8a9a'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(cx + (g.dir > 0 ? 8 : -8), 2); ctx.lineTo(cx + g.dir * 20, -6); ctx.stroke();
    ctx.fillStyle = '#7ec8f2';
    ctx.beginPath(); ctx.arc(cx + g.dir * 22, -6, 3, 0, Math.PI * 2); ctx.fill();
    // Droplets while watering.
    if (world.particles.length) {
      ctx.fillStyle = '#7ec8f2';
      for (const pt of world.particles) {
        ctx.beginPath(); ctx.arc(pt.x - g.x, pt.y - (g.y + bob), 2.5, 0, Math.PI * 2); ctx.fill();
      }
    }
  }
  // Hand tool / trowel.
  if (world.tool === 'hand') {
    ctx.fillStyle = '#f2c89b';
    ctx.beginPath(); ctx.arc(g.dir * 14, 6, 5, 0, Math.PI * 2); ctx.fill();
  }
  if (world.tool === 'trowel') {
    ctx.strokeStyle = '#c9c9c9'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(g.dir * 10, 4); ctx.lineTo(g.dir * 20, -4); ctx.stroke();
  }
  ctx.restore();
}

function drawBeesAndRain() {
  for (const b of world.bees) {
    ctx.fillStyle = '#ffcf3f';
    ctx.beginPath(); ctx.arc(b.x, b.y, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,.8)';
    ctx.beginPath(); ctx.ellipse(b.x - 3, b.y - 4, 4, 2.5, -0.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.ellipse(b.x + 3, b.y - 4, 4, 2.5, 0.6, 0, Math.PI * 2); ctx.fill();
  }
  if (world.weather === 'rain') {
    ctx.strokeStyle = 'rgba(174,214,241,.55)';
    ctx.lineWidth = 1.5;
    for (const r of world.rain) {
      ctx.beginPath(); ctx.moveTo(r.x, r.y); ctx.lineTo(r.x - 4, r.y + 14); ctx.stroke();
    }
  }
}

function drawFloaters() {
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  for (const f of world.floaters) {
    ctx.globalAlpha = Math.max(0, 1 - f.t / 1.6);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, f.x, f.y);
  }
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
}

function drawOverlay() {
  if (!world.started) {
    ctx.fillStyle = 'rgba(20,12,34,.72)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd968';
    ctx.font = 'bold 44px Georgia, serif';
    ctx.fillText('Emberglow Terrace', W / 2, 168);
    ctx.fillStyle = '#f3eeda';
    ctx.font = '16px sans-serif';
    ctx.fillText('A rooftop garden above the city — ten late-summer days,', W / 2, 208);
    ctx.fillText('twelve terracotta planters, and one dusk cart that pays in coins.', W / 2, 232);
    ctx.font = 'bold 15px sans-serif';
    ctx.fillStyle = '#bfe8a0';
    ctx.fillText('Sow · Water · Chase the snails · Harvest at dusk · Earn 250 coins', W / 2, 272);
    ctx.fillStyle = '#ffd968';
    ctx.font = 'bold 18px sans-serif';
    ctx.fillText('Click or press Enter to start', W / 2, 330);
    ctx.fillStyle = '#d8d2ba';
    ctx.font = '13px sans-serif';
    ctx.fillText('WASD / arrows walk · 1–4 tools · Q change seed · F refill can · B buy seed · Space work a bed', W / 2, 366);
    ctx.fillText('Sunflowers call the bees · Moonflowers only grow at dusk · Rain waters everything free', W / 2, 388);
    ctx.textAlign = 'left';
    return;
  }
  if (world.over) {
    ctx.fillStyle = 'rgba(20,12,34,.78)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = world.won ? '#ffd968' : '#f3eeda';
    ctx.font = 'bold 40px Georgia, serif';
    ctx.fillText(world.won ? '🌟 Terrace Keeper! 🌟' : 'Season Over', W / 2, 190);
    ctx.fillStyle = '#f3eeda';
    ctx.font = '17px sans-serif';
    ctx.fillText(
      world.won
        ? `You earned ${world.coins} coins in ten days — the terrace glows with your name on it.`
        : `You finished with ${world.coins} coins — ${GOAL_COINS - world.coins} short of Keeper. The terrace will wait for you.`,
      W / 2, 232,
    );
    ctx.fillStyle = '#bfe8a0';
    ctx.font = '15px sans-serif';
    ctx.fillText(`${world.harvestedTotal} crops harvested · ${world.compost} wilted beds composted`, W / 2, 268);
    ctx.fillStyle = '#ffd968';
    ctx.font = 'bold 17px sans-serif';
    ctx.fillText('Press R to plant again', W / 2, 320);
    ctx.textAlign = 'left';
  }
  if (world.paused) {
    ctx.fillStyle = 'rgba(0,0,0,.45)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#f3eeda';
    ctx.font = 'bold 30px sans-serif';
    ctx.fillText('Paused — press P to continue', W / 2, H / 2);
    ctx.textAlign = 'left';
  }
}

// ---------- HUD (DOM) ----------
const $ = id => document.getElementById(id);
function renderHUD() {
  $('season').textContent = `🌇 Late Summer — Day ${world.day} of ${SEASON_DAYS}`;
  $('dayline').textContent = `${WEATHER_LABEL[world.weather]} · ${world.phase} · ${Math.max(0, Math.ceil(DAY_SECONDS - world.dayTime))}s left today`;
  const pips = $('pips');
  if (pips.children.length !== SEASON_DAYS) {
    pips.innerHTML = '';
    for (let d = 1; d <= SEASON_DAYS; d++) {
      const i = document.createElement('i');
      i.title = `Day ${d}: ${WEATHER_LABEL[weatherOf(d)]}`;
      pips.appendChild(i);
    }
  }
  [...pips.children].forEach((el, i) => {
    el.className = i + 1 < world.day ? 'done' : i + 1 === world.day ? 'today' : '';
  });
  $('sunfill').style.width = `${Math.min(100, (world.dayTime / DAY_SECONDS) * 100)}%`;
  $('weather').textContent = `${WEATHER_LABEL[world.weather]}${world.weather === 'rain' ? ' — free watering!' : ''}`;
  $('coins').textContent = `🪙 ${world.coins}`;
  $('goal').textContent = `Goal ${GOAL_COINS} coins · ${world.dayEarned ? `sold ${world.dayEarned} yesterday` : 'basket sells at dusk'}`;
  // Seed inventory.
  const si = $('inv-seeds');
  si.innerHTML = '<div class="cap">Seeds</div>';
  for (const k of CROP_ORDER) {
    const d = document.createElement('div');
    d.className = 'slot' + (world.seedSel === k ? ' sel' : '');
    d.innerHTML = `${CROPS[k].emoji} ${world.seeds[k]}<small>${CROPS[k].name} · ${CROPS[k].seedCost}c</small>`;
    d.onclick = () => { world.seedSel = k; world.tool = 'seeds'; ensureAudio(); };
    si.appendChild(d);
  }
  // Basket.
  const bk = $('inv-basket');
  bk.innerHTML = '<div class="cap">Harvest basket · sells at dusk</div>';
  for (const k of CROP_ORDER) {
    const d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = `${CROPS[k].emoji} ${world.basket[k]}<small>${CROPS[k].name} · ${CROPS[k].sell}c</small>`;
    bk.appendChild(d);
  }
  // Tools.
  const tools = [
    ['seeds', '🌱 Seeds', 'Q cycle'], ['can', '🚿 Can', `${Math.round(world.canWater)}%`],
    ['hand', '✋ Hand', 'swat · pick'], ['trowel', '🥄 Trowel', 'clear wilt'],
  ];
  const tl = $('tools');
  tl.innerHTML = '';
  for (const [id, label, sub] of tools) {
    const d = document.createElement('div');
    d.className = 'tool' + (world.tool === id ? ' sel' : '');
    d.innerHTML = `${label}<small>${sub}</small>` + (id === 'can' ? '<div id="canmeter"><div id="canfill"></div></div>' : '');
    d.onclick = () => { world.tool = id; ensureAudio(); };
    tl.appendChild(d);
  }
  const cf = $('canfill');
  if (cf) cf.style.width = `${world.canWater}%`;
  // Compost + message.
  $('compost').textContent = `🍂 Compost ${world.compost}`;
  const msg = $('msg');
  msg.textContent = world.messageT > 0 ? world.message : '';
  msg.style.opacity = world.messageT > 0 ? 1 : 0;
}

// ---------- input ----------
function canvasPos(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (W / r.width), y: (e.clientY - r.top) * (H / r.height) };
}
canvas.addEventListener('click', e => {
  ensureAudio();
  if (!world.started) { world.started = true; return; }
  if (world.over) return;
  const { x, y } = canvasPos(e);
  mouse = { x, y };
  // Barrel / cart clicks.
  if (x >= BARREL.x && x <= BARREL.x + BARREL.w && y >= BARREL.y && y <= BARREL.y + BARREL.h) {
    world.gardener.tx = BARREL.x + 60; world.gardener.ty = BARREL.y + 110;
    setTimeout(refillCan, 350);
    return;
  }
  if (x >= CART.x && x <= CART.x + CART.w && y >= CART.y && y <= CART.y + CART.h) {
    world.gardener.tx = CART.x - 10; world.gardener.ty = CART.y + 110;
    setTimeout(buySeed, 350);
    return;
  }
  const bed = nearestBed(x, y);
  if (bed) {
    const c = bedCenter(bed);
    world.gardener.tx = c.x; world.gardener.ty = c.y + 62;
    setTimeout(() => useToolOn(bed), 320);
  } else {
    world.gardener.tx = x; world.gardener.ty = y;
  }
});
window.addEventListener('keydown', e => {
  const g = world.gardener;
  const stepPx = 26;
  if (e.key === 'Enter' && !world.started) { world.started = true; ensureAudio(); return; }
  if (e.key === 'r' || e.key === 'R') {
    if (world.over) { const w2 = newWorld(world.seed + 1); Object.assign(world, w2); world.started = true; }
    return;
  }
  if (!world.started || world.over) return;
  if (e.key === 'p' || e.key === 'P') { world.paused = !world.paused; return; }
  if (e.key === 'm' || e.key === 'M') { world.muted = !world.muted; setMuted(world.muted); return; }
  if (e.key === 'q' || e.key === 'Q') {
    const i = CROP_ORDER.indexOf(world.seedSel);
    world.seedSel = CROP_ORDER[(i + 1) % CROP_ORDER.length];
    world.tool = 'seeds';
    say(`Seed in hand: ${CROPS[world.seedSel].name}`);
    return;
  }
  if (e.key === 'f' || e.key === 'F') { refillCan(); return; }
  if (e.key === 'b' || e.key === 'B') { buySeed(); return; }
  if (e.key === ' ') {
    e.preventDefault();
    const bed = nearestBed(g.x, g.y - 40);
    if (bed) useToolOn(bed);
    return;
  }
  const map = { '1': 'seeds', '2': 'can', '3': 'hand', '4': 'trowel' };
  if (map[e.key]) { world.tool = map[e.key]; return; }
  const dx = (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') ? stepPx
    : (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') ? -stepPx : 0;
  const dy = (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') ? stepPx
    : (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') ? -stepPx : 0;
  if (dx || dy) {
    e.preventDefault();
    g.tx = Math.max(30, Math.min(W - 30, g.x + dx));
    g.ty = Math.max(430, Math.min(H - 24, g.y + dy));
  }
});

// ---------- main loop ----------
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  elapsed += dt;
  step(dt);
  drawSky();
  drawTerrace();
  drawBarrelAndCart();
  drawPlanters();
  drawGardener();
  drawBeesAndRain();
  drawFloaters();
  drawOverlay();
  renderHUD();
  requestAnimationFrame(frame);
}

// Expose a tiny handle for headless tests and screenshots.
window.__emberglow = { world, CROPS, step, useToolOn, plantAt, waterAt, harvestAt, endDay };
requestAnimationFrame(frame);
