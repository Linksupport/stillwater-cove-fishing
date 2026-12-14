// The game: state machine (aim, cast, wait, bite, fight, landed), spots, gear,
// shop, day log, HUD, input and deterministic screenshot modes.

import { drawScene, spotX, WATER_Y } from './scene.js';
import { drawFishAt } from './scene.js';
import { SPECIES, BAITS, rollWeight, valueOf } from './species.js';
import { play, ensureAudio, setMuted } from './audio.js';

// ---------------------------------------------------------------- seeded RNG
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------- gear
const RODS = [
  { id: 'bamboo', name: 'Bamboo rod', price: 0, range: 0.55, tensionTol: 0.55, reelPower: 1.0 },
  { id: 'willow', name: 'Willow rod', price: 60, range: 0.75, tensionTol: 0.7, reelPower: 1.2 },
  { id: 'heron', name: 'Heron rod', price: 180, range: 1.0, tensionTol: 0.88, reelPower: 1.45 },
];

const SPOTS = [
  { id: 'shallows', name: 'Shallows' },
  { id: 'reeds', name: 'Reeds' },
  { id: 'deep', name: 'Deep' },
];

const TIME_NAMES = [[0.0, 'Night'], [0.1, 'Dawn'], [0.25, 'Morning'], [0.5, 'Noon'], [0.72, 'Evening'], [0.85, 'Dusk'], [0.94, 'Night']];

function timeName(tod) {
  let name = 'Night';
  for (const [at, n] of TIME_NAMES) if (tod >= at) name = n;
  return name;
}

function timeOfDayClass(tod) {
  if (tod < 0.1 || tod >= 0.94) return 'night';
  if (tod < 0.25) return 'dawn';
  if (tod < 0.72) return 'day';
  if (tod < 0.85) return 'day';
  return 'dusk';
}

// ---------------------------------------------------------------- persistence
const SAVE_KEY = 'stillwater-cove-v1';

function loadState() {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) {
      const s = JSON.parse(raw);
      return {
        coins: s.coins ?? 0,
        caughtIds: new Set(s.caughtIds ?? []),
        bestDay: s.bestDay ?? 0,
        days: s.days ?? 1,
      };
    }
  } catch { /* fresh start */ }
  return { coins: 0, caughtIds: new Set(), bestDay: 0, days: 1 };
}

function saveState(persist) {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      coins: persist.coins,
      caughtIds: [...persist.caughtIds],
      bestDay: persist.bestDay,
      days: persist.days,
    }));
  } catch { /* storage unavailable */ }
}

// ---------------------------------------------------------------- main
const canvas = document.getElementById('scene');
const ctx = canvas.getContext('2d');
const W = canvas.width, H = canvas.height;
const wy = H * WATER_Y;

const els = {
  tod: document.getElementById('tod'),
  coins: document.getElementById('coins'),
  catches: document.getElementById('catches'),
  gear: document.getElementById('gear'),
  catchList: document.getElementById('catch-list'),
  dayTotals: document.getElementById('day-totals'),
  speciesGrid: document.getElementById('species-grid'),
  shopBaits: document.getElementById('shop-baits'),
  shopGear: document.getElementById('shop-gear'),
  fightBar: document.getElementById('fight-bar'),
  fightSafe: document.getElementById('fight-safe'),
  fightFish: document.getElementById('fight-fish'),
  tensionFill: document.getElementById('tension-fill'),
  fightLabel: document.getElementById('fight-label'),
  catchCard: document.getElementById('catch-card'),
  catchFish: document.getElementById('catch-fish'),
  catchName: document.getElementById('catch-name'),
  catchDetails: document.getElementById('catch-details'),
  catchNew: document.getElementById('catch-new'),
  catchOk: document.getElementById('catch-ok'),
  duskSummary: document.getElementById('dusk-summary'),
  duskLine: document.getElementById('dusk-line'),
  duskList: document.getElementById('dusk-list'),
  nextDay: document.getElementById('next-day'),
  help: document.getElementById('help'),
  toast: document.getElementById('toast'),
};

const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');
const SEED = (params.get('seed') ?? 7) | 0;

const persist = loadState();

const G = {
  phase: 'aim',       // aim | power | flying | wait | bite | fight | landed | dusk
  tod: 0.16,          // fraction of day, advances per cast
  t: 0,               // seconds elapsed
  aimX: spotX('shallows', W) / W,
  spot: 'shallows',
  power: 0,           // 0..1 while charging
  powerDir: 1,
  charging: false,
  bobber: null,       // {x, y, vis, dip, exclaim}
  fish: null,         // current hooked fish
  tension: 0,
  reeling: false,
  rodAngle: 0.0,
  ripples: [],
  dayCatches: [],
  dayCoins: 0,
  bait: BAITS[0],
  ownedBaits: new Set(['worm']),
  rod: RODS[0],
  hookCount: 0,
  toastTimer: 0,
};

// ---------------------------------------------------------------- species pick
function pickSpecies(rng, spot, tod, bait) {
  const tClass = timeOfDayClass(tod);
  const pool = [];
  for (const sp of SPECIES) {
    if (sp.depth !== 'any' && sp.depth !== spot) continue;
    let w = 7 - sp.rarity; // rarer => smaller weight
    if (sp.junk) w = 1.2;
    if (sp.time !== 'any' && sp.time !== tClass) w *= 0.25;
    if (!sp.baits.includes(bait.id)) w *= 0.2;
    if (w > 0) pool.push([sp, w]);
  }
  let total = 0;
  for (const [, w] of pool) total += w;
  let r = rng() * total;
  for (const [sp, w] of pool) {
    r -= w;
    if (r <= 0) return sp;
  }
  return pool[pool.length - 1]?.[0] ?? SPECIES[0];
}

function hookFish(sp, rng) {
  const weight = rollWeight(sp, rng);
  return {
    sp, weight, value: valueOf(sp, weight),
    stamina: 1,
    surge: 0,
    marker: 0.5,     // 0..1 position on the fight track
    safeX: 0.3, safeW: 0.35,
    pull: 0.55,
    px: 40 + sp.len * 70,
    x: G.bobber ? G.bobber.x : 0.5,
    y: wy + 80,
    angle: Math.PI,
  };
}

// ---------------------------------------------------------------- casting
function startCharge() {
  if (G.phase !== 'aim') return;
  G.phase = 'power';
  G.charging = true;
  G.power = 0;
  G.powerDir = 1;
}

function releaseCast() {
  if (G.phase !== 'power') return;
  G.charging = false;
  const p = G.power;
  // flight from the dock toward the aim marker, distance limited by power and rod
  const dockX = 0.06;
  const targetX = Math.min(0.95, dockX + p * 0.95 * G.rod.range + (G.aimX - dockX) * 0.35 * p);
  G.phase = 'flying';
  play('cast');
  G.castAnim = { from: dockX, to: targetX, t: 0, dur: 0.55 + p * 0.3, power: p };
  G.rodAngle = 0.55;
}

function landBobber() {
  const spot = spotForX(G.bobber.x);
  G.spot = spot;
  G.phase = 'wait';
  G.bobber.dip = false;
  G.bobber.exclaim = false;
  play('plop');
  // time of day advances with each cast
  G.tod = Math.min(0.99, G.tod + 0.045);
  scheduleBite();
}

function spotForX(xf) {
  // nearest of the three zones by x fraction
  const opts = SPOTS.map((s) => [s.id, Math.abs(spotX(s.id, W) / W - xf)]);
  opts.sort((a, b) => a[1] - b[1]);
  return opts[0][0];
}

let biteTimer = 0;
function scheduleBite() {
  const rng = mulberry32(SEED + G.hookCount * 991 + Math.floor(G.t * 7));
  biteTimer = 1.5 + rng() * 4.5;
}

function biteNow() {
  const rng = mulberry32((SEED * 31 + G.hookCount * 997 + Math.floor(G.t * 13)) >>> 0);
  const sp = pickSpecies(rng, G.spot, G.tod, G.bait);
  G.fish = hookFish(sp, rng);
  G.phase = 'bite';
  G.bobber.dip = true;
  G.bobber.exclaim = true;
  G.hookCount++;
  play('bite');
  G.biteWindow = 1.4; // seconds to hook
}

function tryHook() {
  if (G.phase !== 'bite') return;
  G.phase = 'fight';
  G.bobber.exclaim = false;
  G.tension = 0.2;
  G.fightT = 0;
  play('reel');
}

function missBite() {
  G.phase = 'wait';
  G.bobber.dip = false;
  G.bobber.exclaim = false;
  G.fish = null;
  scheduleBite();
}

// ---------------------------------------------------------------- the fight
function updateFight(dt) {
  const f = G.fish;
  if (!f) return;
  G.fightT += dt;

  // fish stamina and surges
  f.stamina -= dt * 0.018;
  // surge timing: fish pulls in bursts
  f.surge = Math.max(0, f.surge - dt);
  if (f.surge === 0 && mulberryCheck()) f.surge = 0.7 + f.sp.rarity * 0.15;
  const surging = f.surge > 0 && f.stamina > 0.15;
  f.pull = surging ? 0.9 : 0.3;

  // marker physics: fish marker wanders; reeling drags it toward the left (boat)
  // safe zone wanders too — keep the marker inside it
  f.safeX = 0.15 + 0.35 * (0.5 + 0.5 * Math.sin(G.fightT * 0.9 + f.sp.rarity));
  f.safeW = 0.34;
  const fishWander = Math.sin(G.fightT * (1.1 + f.sp.rarity * 0.25)) * (surging ? 0.16 : 0.07);
  f.marker += fishWander * dt * 3;
  if (G.reeling) {
    f.marker -= dt * 0.22 * G.rod.reelPower;
    // reeling during a surge strains the line
    if (surging) G.tension += dt * (0.38 + f.sp.rarity * 0.045) * (1.1 - G.rod.tensionTol);
    else G.tension += dt * 0.06 * (1.1 - G.rod.tensionTol);
    if (Math.random() < dt * 8) play('reel');
  } else {
    G.tension -= dt * 0.22;
    // the fish runs when you ease off while it surges
    if (surging) f.marker += dt * 0.1;
  }
  // being inside the safe zone while reeling is "good form": drains the fish
  const inSafe = f.marker > f.safeX && f.marker < f.safeX + f.safeW;
  if (G.reeling && inSafe) f.stamina -= dt * 0.13;
  else if (!G.reeling) f.stamina -= dt * 0.012;
  if (G.tension >= 1) { lineSnap(); return; }
  if (f.stamina <= 0) { landFish(); return; }
  G.tension = Math.max(0, Math.min(1, G.tension));
  f.marker = Math.max(0.02, Math.min(0.98, f.marker));

  // the fish's body in the water: swims left toward the dock, thrashes when surging
  f.x += (G.bobber.x - f.x) * dt * 1.2;
  const targetY = wy + 40 + (1 - f.stamina) * -60 + (surging ? Math.sin(G.fightT * 9) * 26 : 0);
  f.y += (targetY - f.y) * dt * 3;
  // heading left with a thrash tilt; drawFishAt mirrors so the belly stays down
  f.angle = Math.PI + Math.sin(G.fightT * 3) * 0.5;

  if (G.tension > 0.75) play('tension');
}

function mulberryCheck() {
  // sparse random surge starts
  return Math.random() < 0.02;
}

function lineSnap() {
  play('snap');
  toast('The line snapped! ' + G.fish.sp.name + ' got away.');
  G.fish = null;
  G.phase = 'wait';
  G.tension = 0;
  G.bobber.dip = false;
  scheduleBite();
}

function landFish() {
  play('splash');
  const f = G.fish;
  G.phase = 'landed';
  const isNew = !persist.caughtIds.has(f.sp.id);
  if (!f.sp.junk) {
    persist.caughtIds.add(f.sp.id);
    saveState(persist);
  }
  // record the day
  G.dayCatches.push({ sp: f.sp, weight: f.weight, value: f.value });
  showCatchCard(f, isNew);
}

// ---------------------------------------------------------------- catch card
function showCatchCard(f, isNew) {
  els.catchName.textContent = f.sp.name;
  els.catchDetails.textContent =
    `${f.weight.toFixed(2)} kg · worth ${f.value} coins` + (f.sp.junk ? ' · well, it\u2019s something' : '');
  els.catchNew.classList.toggle('hidden', !isNew);
  els.catchCard.classList.remove('hidden');
  // draw the fish on the card canvas
  const cctx = els.catchFish.getContext('2d');
  cctx.clearRect(0, 0, 220, 120);
  cctx.save();
  cctx.translate(110, 60);
  drawFishAt(cctx, f.sp.draw, f.sp.len, f.sp.colors, 0, 0, 150, 0);
  cctx.restore();
  play('coin');
}

function dismissCard() {
  els.catchCard.classList.add('hidden');
  G.fish = null;
  G.tension = 0;
  G.phase = 'wait';
  G.bobber.dip = false;
  scheduleBite();
  renderLog();
}

els.catchOk.addEventListener('click', () => dismissCard());

// ---------------------------------------------------------------- selling & dusk
function sellDay() {
  const total = G.dayCatches.reduce((n, c) => n + c.value, 0);
  persist.coins += total;
  G.dayCoins = total;
  persist.bestDay = Math.max(persist.bestDay, total);
  persist.days++;
  saveState(persist);
  return total;
}

function showDusk() {
  play('dusk');
  const total = sellDay();
  const nFish = G.dayCatches.filter((c) => !c.sp.junk).length;
  const nKg = G.dayCatches.reduce((n, c) => n + c.weight, 0);
  const newSpecies = G.dayCatches.filter((c) => !c.sp.junk && !persist.caughtIds.has(c.sp.id)).length;
  els.duskLine.textContent = `Day ${persist.days - 1} is over. The day was worth ${total} coins.`;
  els.duskList.innerHTML = '';
  const rows = [
    ['Catches kept', `${nFish} fish`],
    ['Total weight', `${nKg.toFixed(1)} kg`],
    ['Coins earned', `${total}`],
    ['Purse', `${persist.coins}`],
    ['Species seen', `${persist.caughtIds.size} / ${SPECIES.filter((s) => !s.junk).length}`],
  ];
  if (newSpecies > 0) rows.push(['New species', `${newSpecies}`]);
  for (const [k, v] of rows) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${k}</span><span>${v}</span>`;
    els.duskList.appendChild(li);
  }
  els.duskSummary.classList.remove('hidden');
}

function nextDay() {
  els.duskSummary.classList.add('hidden');
  G.dayCatches = [];
  G.dayCoins = 0;
  G.tod = 0.12;
  G.phase = 'aim';
  G.bobber = null;
  renderLog();
  renderShop();
  renderHud();
  toast('A new dawn on Stillwater Cove.');
}

els.nextDay.addEventListener('click', () => nextDay());

// ---------------------------------------------------------------- HUD & log
function renderHud() {
  els.tod.textContent = timeName(G.tod);
  els.coins.textContent = `${persist.coins} coins`;
  els.catches.textContent = `${G.dayCatches.length} caught`;
  els.gear.textContent = `${G.rod.name} · Bait: ${G.bait.name}`;
}

function renderLog() {
  els.catchList.innerHTML = '';
  for (const c of G.dayCatches) {
    const li = document.createElement('li');
    li.innerHTML = `<span>${c.sp.name}</span><span class="wt">${c.weight.toFixed(2)} kg</span>`;
    els.catchList.appendChild(li);
  }
  const kg = G.dayCatches.reduce((n, c) => n + c.weight, 0);
  const coins = G.dayCatches.reduce((n, c) => n + c.value, 0);
  els.dayTotals.textContent = G.dayCatches.length === 0
    ? 'Nothing yet today.'
    : `${G.dayCatches.length} fish · ${kg.toFixed(1)} kg · ${coins} coins`;
  // species grid
  els.speciesGrid.innerHTML = '';
  for (const sp of SPECIES) {
    if (sp.junk) continue;
    const cell = document.createElement('div');
    cell.className = 'species-cell';
    const c = document.createElement('canvas');
    c.width = 90; c.height = 60;
    cell.appendChild(c);
    const cc = c.getContext('2d');
    cc.save();
    cc.translate(45, 30);
    if (persist.caughtIds.has(sp.id)) {
      drawFishAt(cc, sp.draw, sp.len, sp.colors, 0, 0, 74, 0);
    } else {
      // silhouette
      cc.globalAlpha = 0.35;
      cc.fillStyle = '#0a0f18';
      cc.globalCompositeOperation = 'source-over';
      const shadow = { body: '#233042', belly: '#233042', fin: '#233042', dot: '#233042' };
      drawFishAt(cc, sp.draw, sp.len, shadow, 0, 0, 74, 0);
    }
    cc.restore();
    cell.title = persist.caughtIds.has(sp.id) ? sp.name : 'Unknown';
    els.speciesGrid.appendChild(cell);
  }
}

function renderShop() {
  const baitHead = document.createElement('h2');
  baitHead.textContent = 'Bait';
  els.shopBaits.innerHTML = '';
  els.shopBaits.appendChild(baitHead);
  for (const b of BAITS) {
    const btn = document.createElement('button');
    const owned = G.ownedBaits.has(b.id);
    btn.innerHTML = owned || b.price === 0
      ? `${b.name}${G.bait.id === b.id ? ' ✓' : ''}`
      : `${b.name}<span class="price">${b.price}c</span>`;
    if (G.bait.id === b.id) btn.classList.add('active');
    btn.disabled = !owned && b.price > 0 && persist.coins < b.price;
    btn.addEventListener('click', () => {
      if (owned || b.price === 0) { G.bait = b; }
      else {
        persist.coins -= b.price;
        G.ownedBaits.add(b.id);
        G.bait = b;
        play('buy');
        toast(`Bought ${b.name}.`);
      }
      saveState(persist);
      renderShop(); renderHud();
    });
    els.shopBaits.appendChild(btn);
  }
  const gearHead = document.createElement('h2');
  gearHead.textContent = 'Rods';
  els.shopGear.innerHTML = '';
  els.shopGear.appendChild(gearHead);
  for (const r of RODS) {
    if (r.id === RODS[0].id) continue;
    const owned = G.rod.id === r.id || ownedRod(r);
    const btn = document.createElement('button');
    btn.innerHTML = owned
      ? `${r.name}${G.rod.id === r.id ? ' ✓' : ''}`
      : `${r.name}<span class="price">${r.price}c</span>`;
    if (G.rod.id === r.id) btn.classList.add('active');
    btn.disabled = !owned && persist.coins < r.price;
    btn.addEventListener('click', () => {
      if (owned) { G.rod = r; }
      else {
        persist.coins -= r.price;
        G.ownedRods.add(r.id);
        G.rod = r;
        play('buy');
        toast(`Bought the ${r.name}: casts reach farther, the line forgives more.`);
      }
      saveState(persist);
      renderShop(); renderHud();
    });
    els.shopGear.appendChild(btn);
  }
}

G.ownedRods = new Set(['bamboo']);
function ownedRod(r) { return G.ownedRods.has(r.id); }

function toast(msg) {
  els.toast.textContent = msg;
  els.toast.classList.remove('hidden');
  G.toastTimer = 2.6;
}

// ---------------------------------------------------------------- input
let muted = false;
function toggleMute() {
  muted = !muted;
  setMuted(muted);
  toast(muted ? 'Muted' : 'Sound on');
}

function primaryAction() {
  ensureAudio();
  switch (G.phase) {
    case 'aim': startCharge(); break;
    case 'power': releaseCast(); break;
    case 'bite': tryHook(); break;
    case 'fight': /* handled by hold */ break;
    case 'wait': // reel in an empty line
      G.phase = 'aim';
      G.bobber = null;
      break;
  }
}

canvas.addEventListener('pointerdown', (e) => {
  ensureAudio();
  const x = e.offsetX / canvas.clientWidth;
  if (G.phase === 'aim' || G.phase === 'power') {
    if (G.phase === 'aim') { G.aimX = clamp(x, 0.18, 0.95); startCharge(); }
  } else if (G.phase === 'bite') tryHook();
  else if (G.phase === 'fight') G.reeling = true;
  else if (G.phase === 'wait') { G.phase = 'aim'; G.bobber = null; }
});
canvas.addEventListener('pointerup', () => {
  if (G.phase === 'power') releaseCast();
  G.reeling = false;
});
canvas.addEventListener('pointermove', (e) => {
  if (G.phase === 'aim') {
    const x = e.offsetX / canvas.clientWidth;
    G.aimX = clamp(x, 0.18, 0.95);
  }
});

window.addEventListener('keydown', (e) => {
  ensureAudio();
  if (e.repeat) return;
  switch (e.code) {
    case 'Space':
      e.preventDefault();
      if (G.phase === 'fight') G.reeling = true;
      else primaryAction();
      break;
    case 'ArrowLeft':
      G.aimX = clamp(G.aimX - 0.04, 0.18, 0.95); break;
    case 'ArrowRight':
      G.aimX = clamp(G.aimX + 0.04, 0.18, 0.95); break;
    case 'Digit1': selectBait(0); break;
    case 'Digit2': selectBait(1); break;
    case 'Digit3': selectBait(2); break;
    case 'KeyM': toggleMute(); break;
  }
});
window.addEventListener('keyup', (e) => {
  if (e.code === 'Space' && G.phase === 'fight') G.reeling = false;
});

function selectBait(i) {
  const b = BAITS[i];
  if (!b) return;
  if (G.ownedBaits.has(b.id) || b.price === 0) { G.bait = b; renderShop(); renderHud(); }
  else toast(`Buy ${b.name} in the shop first.`);
}

function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

// ---------------------------------------------------------------- the loop
let last = 0;
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
  last = now;
  G.t += dt;
  step(dt);
  draw();
  requestAnimationFrame(frame);
}

function step(dt) {
  if (SHOT && SHOT !== 'title') return; // shot states are frozen, not simulated
  // power meter
  if (G.charging) {
    G.power += G.powerDir * dt * 0.9;
    if (G.power > 1) { G.power = 1; G.powerDir = -1; }
    if (G.power < 0) { G.power = 0; G.powerDir = 1; }
  }
  // cast flight
  if (G.phase === 'flying' && G.castAnim) {
    G.castAnim.t += dt;
    const k = Math.min(1, G.castAnim.t / G.castAnim.dur);
    const x = G.castAnim.from + (G.castAnim.to - G.castAnim.from) * k;
    const arc = Math.sin(k * Math.PI);
    G.bobber = { x, y: wy + 4 - arc * 130, vis: true, dip: false, exclaim: false };
    G.rodAngle = 0.55 - k * 0.35;
    if (k >= 1) { G.bobber.y = wy + 6; landBobber(); }
  }
  // waiting for a bite
  if (G.phase === 'wait') {
    G.rodAngle += (0.05 - G.rodAngle) * dt * 2;
    if (G.bobber) {
      G.bobber.dip = false;
      biteTimer -= dt;
      if (biteTimer <= 0) biteNow();
    }
  }
  if (G.phase === 'bite') {
    G.biteWindow -= dt;
    G.rodAngle = 0.3;
    if (G.biteWindow <= 0) missBite();
  }
  if (G.phase === 'fight') {
    updateFight(dt);
  }
  els.fightBar.classList.toggle('hidden', G.phase !== 'fight');
  if (G.phase === 'fight') {
    const f = G.fish;
    if (f) {
      els.fightSafe.style.left = `${f.safeX * 100}%`;
      els.fightSafe.style.width = `${f.safeW * 100}%`;
      els.fightFish.style.left = `${f.marker * 100}%`;
      els.tensionFill.style.width = `${G.tension * 100}%`;
      els.fightLabel.textContent =
        G.tension > 0.8 ? 'The line is about to snap — ease off!'
        : G.reeling ? 'Reeling…'
        : 'Hold click / space to reel';
    }
  }
  // day end at dusk once nothing is in flight
  if (G.phase !== 'landed' && G.phase !== 'dusk' && G.tod >= 0.97) {
    endDayIfNeeded();
  }
  if (G.toastTimer > 0) {
    G.toastTimer -= dt;
    if (G.toastTimer <= 0) els.toast.classList.add('hidden');
  }
  renderHud();
}

function endDayIfNeeded() {
  if (G.phase === 'dusk') return;
  if (G.tod < 0.97) return;
  if (G.phase === 'fight' || G.phase === 'flying') return;
  G.phase = 'dusk';
  showDusk();
}

function draw() {
  const s = {
    tod: G.tod,
    t: G.t,
    spotsOpen: ['shallows', 'reeds', 'deep'],
    bobber: G.bobber,
    fight: G.phase === 'fight' || G.phase === 'landed' ? fightForScene() : null,
    tension: G.tension,
    rodAngle: G.rodAngle,
    reeling: G.reeling,
    seed: SEED % 97,
  };
  drawScene(ctx, W, H, s);
  // aim marker + power meter, drawn on the canvas
  if (G.phase === 'aim' || G.phase === 'power') {
    const x = G.aimX * W;
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 215, 122, 0.9)';
    ctx.lineWidth = 2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.ellipse(x, wy + 8, 26, 9, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    // zone label
    ctx.fillStyle = 'rgba(255, 235, 180, 0.95)';
    ctx.font = '12px system-ui, sans-serif';
    ctx.textAlign = 'center';
    const spot = spotForX(G.aimX);
    ctx.fillText(SPOTS.find((sp) => sp.id === spot).name, x, wy + 34);
    ctx.restore();
    if (G.phase === 'power') {
      // power meter on the canvas
      ctx.save();
      ctx.fillStyle = 'rgba(14, 22, 34, 0.82)';
      ctx.fillRect(W / 2 - 90, H - 66, 180, 14);
      ctx.fillStyle = '#ffd77a';
      ctx.fillRect(W / 2 - 88, H - 64, 176 * G.power, 10);
      ctx.strokeStyle = 'rgba(160, 200, 235, 0.5)';
      ctx.strokeRect(W / 2 - 90, H - 66, 180, 14);
      ctx.restore();
    }
  }
}

function fightForScene() {
  if (!G.fish) return null;
  return {
    species: G.fish.sp,
    px: G.fish.px,
    x: G.fish.x,
    y: G.fish.y,
    angle: G.fish.angle,
  };
}

// ---------------------------------------------------------------- shot modes
// Deterministic, no input: build rich states directly.
function setupShot() {
  const rng = mulberry32(SEED);
  if (SHOT === 'play') {
    // mid-fight: fish on the line, tension, HUD, log
    G.tod = 0.68;
    G.aimX = 0.5;
    G.bobber = { x: 0.52, y: wy + 6, vis: true, dip: false, exclaim: false };
    G.spot = 'reeds';
    G.phase = 'fight';
    G.tension = 0.58;
    const sp = SPECIES.find((s) => s.id === 'reel');
    G.fish = hookFish(sp, rng);
    G.fish.stamina = 0.55;
    G.fish.marker = 0.44;
    G.fish.x = 0.5; G.fish.y = wy + 22; G.fish.px = 120;
    G.reeling = true;
    // fight bar, positioned once (shot states are not simulated)
    els.fightSafe.style.left = `${G.fish.safeX * 100}%`;
    els.fightSafe.style.width = `${G.fish.safeW * 100}%`;
    els.fightFish.style.left = `${G.fish.marker * 100}%`;
    els.tensionFill.style.width = `${G.tension * 100}%`;
    els.fightLabel.textContent = 'Reeling…';
    els.fightBar.classList.remove('hidden');
    // a day already in progress
    G.dayCatches = [
      { sp: SPECIES.find((s) => s.id === 'sunny'), weight: 0.34, value: 3 },
      { sp: SPECIES.find((s) => s.id === 'darter'), weight: 0.21, value: 4 },
      { sp: SPECIES.find((s) => s.id === 'reel'), weight: 0.83, value: 9 },
    ];
    persist.caughtIds.add('sunny'); persist.caughtIds.add('darter'); persist.caughtIds.add('reel');
    persist.coins = 57;
  } else if (SHOT === 'catch') {
    // landed catch card + log/shop visible
    G.tod = 0.4;
    G.bobber = { x: 0.5, y: wy + 6, vis: true, dip: false, exclaim: false };
    G.phase = 'landed';
    const sp = SPECIES.find((s) => s.id === 'crown');
    const f = hookFish(sp, rng);
    f.weight = 6.8; f.value = 74;
    G.fish = f;
    G.dayCatches = [
      { sp: SPECIES.find((s) => s.id === 'sunny'), weight: 0.34, value: 3 },
      { sp: SPECIES.find((s) => s.id === 'moorhen'), weight: 0.51, value: 12 },
      { sp, weight: 6.8, value: 74 },
    ];
    persist.caughtIds.add('sunny'); persist.caughtIds.add('moorhen'); persist.caughtIds.add('reel');
    persist.coins = 122;
    showCatchCard(f, true);
  } else if (SHOT === 'dusk') {
    // day-end summary over an orange-purple sunset, sun still low on the water
    G.tod = 0.87;
    G.phase = 'dusk';
    G.bobber = null;
    G.dayCatches = [
      { sp: SPECIES.find((s) => s.id === 'sunny'), weight: 0.34, value: 3 },
      { sp: SPECIES.find((s) => s.id === 'reel'), weight: 0.83, value: 9 },
      { sp: SPECIES.find((s) => s.id === 'gloam'), weight: 1.62, value: 22 },
      { sp: SPECIES.find((s) => s.id === 'lumen'), weight: 2.9, value: 41 },
    ];
    persist.caughtIds.add('sunny'); persist.caughtIds.add('reel');
    persist.caughtIds.add('gloam'); persist.caughtIds.add('lumen');
    persist.coins = 96;
    showDusk();
  } else if (SHOT === 'title') {
    // early-morning calm: aim state, everything visible
    G.tod = 0.14;
    G.phase = 'aim';
    G.aimX = 0.6;
    persist.coins = 15;
  }
}

// ---------------------------------------------------------------- boot
renderLog();
renderShop();
renderHud();
if (SHOT) { setupShot(); renderLog(); renderShop(); renderHud(); }
requestAnimationFrame(frame);
