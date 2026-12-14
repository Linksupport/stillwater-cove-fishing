// Species table and each species' canvas look: one job, drawing fish that read
// as their species at a glance. All fish are drawn pointing right, centered at
// (0, 0), their whole body inside a box `len` long; callers translate/rotate/
// scale. Every stroke width and every fin is proportional to len — fins never
// protrude more than a quarter of the body length — so fish render correctly
// at any scale.

export const BAITS = [
  { id: 'worm', name: 'Worm', price: 0, tint: '#c96a5a' },
  { id: 'grub', name: 'Corn grub', price: 12, tint: '#e8d06a' },
  { id: 'shiner', name: 'Silver shiner', price: 30, tint: '#bcd4e6' },
];

export const SPECIES = [
  {
    id: 'sunny', name: 'Pumpkin Sunny', value: 4, rarity: 1,
    weight: [0.15, 0.5], depth: 'shallows', time: 'any', baits: ['worm', 'grub'],
    len: 0.42, depthBand: 0.55,
    colors: { body: '#e8963c', belly: '#ffd9a0', fin: '#c46a2a', dot: '#7a4a1a' },
    draw: drawSunny,
  },
  {
    id: 'darter', name: 'Bluebreast Darter', value: 6, rarity: 1,
    weight: [0.1, 0.35], depth: 'shallows', time: 'day', baits: ['worm', 'grub'],
    len: 0.36, depthBand: 0.5,
    colors: { body: '#5a86c8', belly: '#c9dcf0', fin: '#3a5a96', dot: '#1d3a6a' },
    draw: drawDarter,
  },
  {
    id: 'reel', name: 'Reed Perch', value: 10, rarity: 2,
    weight: [0.4, 1.2], depth: 'reeds', time: 'any', baits: ['worm', 'grub'],
    len: 0.58, depthBand: 0.62,
    colors: { body: '#7aa85a', belly: '#d3e8b8', fin: '#4d7a38', dot: '#2a4a1a' },
    draw: drawReedPerch,
  },
  {
    id: 'moorhen', name: 'Moorhen Loach', value: 14, rarity: 2,
    weight: [0.2, 0.7], depth: 'reeds', time: 'dusk', baits: ['grub', 'shiner'],
    len: 0.5, depthBand: 0.66,
    colors: { body: '#8a7a4a', belly: '#d8cca0', fin: '#6a5a34', dot: '#3a3020' },
    draw: drawLoach,
  },
  {
    id: 'ghost', name: 'Ghostling Pike', value: 22, rarity: 3,
    weight: [0.9, 2.8], depth: 'reeds', time: 'dawn', baits: ['shiner'],
    len: 0.85, depthBand: 0.4,
    colors: { body: '#b8ccd8', belly: '#e8f2f8', fin: '#8aa4b4', dot: '#4a5a66' },
    draw: drawPike,
  },
  {
    id: 'gloam', name: 'Gloam Eel', value: 26, rarity: 3,
    weight: [0.6, 2.2], depth: 'deep', time: 'dusk', baits: ['grub', 'shiner'],
    len: 0.95, depthBand: 0.8,
    colors: { body: '#4a5a7a', belly: '#8a9ab8', fin: '#34425c', dot: '#1a2234' },
    draw: drawEel,
  },
  {
    id: 'sinker', name: 'Sinker Cat', value: 34, rarity: 4,
    weight: [2.5, 9], depth: 'deep', time: 'night', baits: ['shiner', 'grub'],
    len: 1.0, depthBand: 0.88,
    colors: { body: '#5c5470', belly: '#a89ab8', fin: '#403a52', dot: '#241f30' },
    draw: drawCat,
  },
  {
    id: 'crown', name: 'Crowned Mara', value: 60, rarity: 5,
    weight: [3, 11], depth: 'deep', time: 'dawn', baits: ['shiner'],
    len: 1.15, depthBand: 0.72,
    colors: { body: '#c89a3c', belly: '#f0e0b0', fin: '#96702a', dot: '#5c4212' },
    draw: drawMara,
  },
  {
    id: 'lumen', name: 'Lumen Trout', value: 48, rarity: 5,
    weight: [1.2, 4.5], depth: 'deep', time: 'night', baits: ['shiner'],
    len: 0.8, depthBand: 0.5,
    colors: { body: '#6ab0b8', belly: '#c8ecf0', fin: '#3a8a96', dot: '#1a4a56' },
    draw: drawTrout,
  },
  {
    id: 'oldboot', name: 'Old Boot', value: 1, rarity: 2,
    weight: [1.5, 2.5], depth: 'any', time: 'any', baits: ['worm', 'grub', 'shiner'],
    len: 0.6, depthBand: 0.9,
    colors: { body: '#5a4a3a', belly: '#8a7460', fin: '#3a2e22', dot: '#201812' },
    draw: drawBoot, junk: true,
  },
];

// ---------------------------------------------------------------- shared parts
// Fin budget: every fin protrudes at most 0.25*len beyond the body outline,
// measured as its own extent; strokes scale with len, never a pixel floor.

const TAIL_X = -0.38; // tail root, fraction of len

/** Tail fin: half-height `spread`*len (<= 0.2), extending 0.16*len back. */
function tailFin(ctx, len, color, spread = 0.16) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(len * TAIL_X, 0);
  ctx.lineTo(len * -0.54, -len * spread);
  ctx.quadraticCurveTo(len * -0.44, 0, len * -0.54, len * spread);
  ctx.closePath();
  ctx.fill();
}

/** Dorsal crest from x0 to x1 (fractions of len), rising `rise`*len above the back. */
function dorsalFin(ctx, len, h, color, x0, x1, rise = 0.09) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(len * x0, -h * len * 0.68);
  ctx.quadraticCurveTo(len * (x0 + x1) / 2, -h * len * 0.68 - len * rise, len * x1, -h * len * 0.72);
  ctx.closePath();
  ctx.fill();
}

/** Anal fin: the belly-side counterpart, dipping `drop`*len below. */
function analFin(ctx, len, h, color, x0, x1, drop = 0.07) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(len * x0, h * len * 0.68);
  ctx.quadraticCurveTo(len * (x0 + x1) / 2, h * len * 0.68 + len * drop, len * x1, h * len * 0.72);
  ctx.closePath();
  ctx.fill();
}

/** A small pectoral paddle at the shoulder, about 0.1*len. */
function pectoralFin(ctx, len, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(len * 0.16, h * len * 0.4);
  ctx.quadraticCurveTo(len * 0.08, h * len * 0.62, len * 0.05, h * len * 0.38);
  ctx.closePath();
  ctx.fill();
}

/** A fusiform body: rounded nose at +len/2, tapering to the tail root. */
function bodyPath(ctx, len, h, tailW = 0.08) {
  ctx.beginPath();
  ctx.moveTo(len * 0.5, 0);
  ctx.quadraticCurveTo(len * 0.24, -h * len, -len * 0.1, -h * len * 0.78);
  ctx.quadraticCurveTo(len * TAIL_X, -h * len * 0.3, len * TAIL_X, -len * tailW);
  ctx.lineTo(len * TAIL_X, len * tailW);
  ctx.quadraticCurveTo(len * TAIL_X, h * len * 0.3, -len * 0.1, h * len * 0.78);
  ctx.quadraticCurveTo(len * 0.24, h * len, len * 0.5, 0);
  ctx.closePath();
}

/** The gill curve behind the head: every species has one. */
function gill(ctx, len, h, color) {
  ctx.strokeStyle = color;
  ctx.lineWidth = len * 0.018;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(len * 0.28, -h * len * 0.5);
  ctx.quadraticCurveTo(len * 0.2, 0, len * 0.28, h * len * 0.5);
  ctx.stroke();
}

/** Eye near the head top: dark pupil with a catchlight. */
function eye(ctx, len, h, x = 0.36) {
  const r = len * 0.04;
  const px = len * x;
  const py = -h * len * 0.42;
  ctx.fillStyle = '#10151c';
  ctx.beginPath(); ctx.arc(px, py, r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f8fc';
  ctx.beginPath(); ctx.arc(px + r * 0.35, py - r * 0.35, r * 0.35, 0, Math.PI * 2); ctx.fill();
}

/** A soft belly highlight, lighter below the lateral line. */
function bellySheen(ctx, len, h, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.ellipse(len * 0.04, h * len * 0.44, len * 0.26, h * len * 0.32, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** Vertical flank bars, count n, stroke proportional to len. */
function bars(ctx, len, h, color, n, weight = 0.04) {
  ctx.strokeStyle = color;
  ctx.lineWidth = len * weight;
  ctx.lineCap = 'round';
  for (let k = 0; k < n; k++) {
    const x = len * (0.22 - k * 0.12);
    const bh = h * len * (0.55 - Math.abs(k - (n - 1) / 2) * 0.1);
    ctx.beginPath();
    ctx.moveTo(x, -bh);
    ctx.quadraticCurveTo(x - len * 0.025, 0, x, bh);
    ctx.stroke();
  }
}

// ---------------------------------------------------------------- species
function drawSunny(ctx, len, c) {
  const h = 0.34;
  tailFin(ctx, len, c.fin, 0.14);
  dorsalFin(ctx, len, h, c.fin, 0.1, -0.14, 0.08);
  analFin(ctx, len, h, c.fin, -0.04, -0.18, 0.06);
  bodyPath(ctx, len, h);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  ctx.fillStyle = c.dot;
  for (let k = 0; k < 5; k++) {
    ctx.beginPath();
    ctx.arc(len * (0.16 - k * 0.09), -len * (0.08 - (k % 2) * 0.06), len * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.36);
}

function drawDarter(ctx, len, c) {
  const h = 0.28;
  tailFin(ctx, len, c.fin, 0.12);
  dorsalFin(ctx, len, h, c.fin, 0.08, -0.14, 0.07);
  bodyPath(ctx, len, h);
  ctx.fillStyle = c.body; ctx.fill();
  bars(ctx, len, h, c.fin, 4, 0.035);
  bellySheen(ctx, len, h, c.belly);
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.37);
}

function drawReedPerch(ctx, len, c) {
  const h = 0.42;
  tailFin(ctx, len, c.fin, 0.17);
  // a long, low spiny crest — the sunfish signature, still within budget
  dorsalFin(ctx, len, h, c.fin, 0.12, -0.16, 0.1);
  analFin(ctx, len, h, c.fin, -0.02, -0.16, 0.08);
  bodyPath(ctx, len, h, 0.07);
  ctx.fillStyle = c.body; ctx.fill();
  bars(ctx, len, h, c.dot, 5, 0.045);
  bellySheen(ctx, len, h, c.belly);
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.34);
}

function drawLoach(ctx, len, c) {
  const h = 0.2;
  tailFin(ctx, len, c.fin, 0.11);
  dorsalFin(ctx, len, h, c.fin, -0.04, -0.2, 0.05);
  bodyPath(ctx, len, h, 0.04);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  // saddle arcs along the back
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.016;
  for (let k = 0; k < 5; k++) {
    ctx.beginPath();
    ctx.arc(len * (0.22 - k * 0.11), -len * h * 0.2, len * 0.07, Math.PI * 1.2, Math.PI * 1.8);
    ctx.stroke();
  }
  // whiskers at the mouth
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.012;
  ctx.beginPath();
  ctx.moveTo(len * 0.46, len * 0.04); ctx.lineTo(len * 0.58, len * 0.09);
  ctx.moveTo(len * 0.46, len * 0.01); ctx.lineTo(len * 0.59, len * 0.0);
  ctx.stroke();
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.4);
}

function drawPike(ctx, len, c) {
  const h = 0.15;
  tailFin(ctx, len, c.fin, 0.12);
  dorsalFin(ctx, len, h, c.fin, -0.1, -0.24, 0.05);
  analFin(ctx, len, h, c.fin, -0.12, -0.24, 0.04);
  bodyPath(ctx, len, h, 0.03);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  ctx.fillStyle = c.dot;
  for (let k = 0; k < 8; k++) {
    const a = k * 2.399;
    ctx.beginPath();
    ctx.arc(len * (-0.02 + Math.cos(a) * 0.22), len * (Math.sin(a) * 0.08), len * 0.018, 0, Math.PI * 2);
    ctx.fill();
  }
  // jaw line of the duckbill
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.011;
  ctx.beginPath();
  ctx.moveTo(len * 0.5, len * 0.02); ctx.lineTo(len * 0.18, len * 0.028);
  ctx.stroke();
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.4);
}

function drawEel(ctx, len, c) {
  // ribbon body: two tapered strokes plus a dorsal ribbon
  ctx.lineCap = 'round';
  ctx.strokeStyle = c.body;
  ctx.lineWidth = len * 0.12;
  ctx.beginPath();
  ctx.moveTo(len * 0.48, 0);
  ctx.quadraticCurveTo(0, -len * 0.12, -len * 0.38, 0);
  ctx.stroke();
  ctx.lineWidth = len * 0.05;
  ctx.beginPath();
  ctx.moveTo(-len * 0.36, 0);
  ctx.quadraticCurveTo(-len * 0.47, len * 0.07, -len * 0.54, -len * 0.03);
  ctx.stroke();
  // dorsal ribbon, a low fin
  ctx.strokeStyle = c.fin;
  ctx.lineWidth = len * 0.024;
  ctx.beginPath();
  ctx.moveTo(len * 0.34, -len * 0.06);
  ctx.quadraticCurveTo(0, -len * 0.17, -len * 0.48, -len * 0.02);
  ctx.stroke();
  // belly sheen
  ctx.strokeStyle = c.belly;
  ctx.lineWidth = len * 0.026;
  ctx.beginPath();
  ctx.moveTo(len * 0.3, len * 0.045);
  ctx.quadraticCurveTo(0, len * 0.12, -len * 0.3, len * 0.025);
  ctx.stroke();
  gill(ctx, len, 0.09, c.dot);
  eye(ctx, len, 0.09, 0.42);
}

function drawCat(ctx, len, c) {
  const h = 0.22;
  tailFin(ctx, len, c.fin, 0.14);
  dorsalFin(ctx, len, h, c.fin, -0.08, -0.2, 0.07);
  bodyPath(ctx, len, h, 0.04);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  // whiskers
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.011;
  ctx.beginPath();
  ctx.moveTo(len * 0.46, len * 0.05); ctx.lineTo(len * 0.6, len * 0.09);
  ctx.moveTo(len * 0.46, len * 0.07); ctx.lineTo(len * 0.58, len * 0.14);
  ctx.moveTo(len * 0.46, -len * 0.02); ctx.lineTo(len * 0.59, -len * 0.05);
  ctx.stroke();
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.36);
}

function drawMara(ctx, len, c) {
  const h = 0.38;
  tailFin(ctx, len, c.fin, 0.16);
  dorsalFin(ctx, len, h, c.fin, 0.08, -0.1, 0.08);
  analFin(ctx, len, h, c.fin, 0.0, -0.14, 0.07);
  bodyPath(ctx, len, h, 0.07);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  // the crown: a crest of short fin spines above the head
  ctx.fillStyle = c.fin;
  ctx.beginPath();
  ctx.moveTo(len * 0.2, -h * len * 0.68);
  for (let k = 0; k < 4; k++) {
    const x = len * (0.2 - k * 0.07);
    ctx.lineTo(x - len * 0.025, -h * len * 0.68 - len * (0.09 - k * 0.01));
    ctx.lineTo(x - len * 0.07, -h * len * 0.7);
  }
  ctx.closePath();
  ctx.fill();
  // sheen arcs on the flank, thin as knife cuts
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.009;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.arc(len * (0.1 - k * 0.09), -len * h * 0.1, len * 0.08, Math.PI * 1.25, Math.PI * 1.75);
    ctx.stroke();
  }
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.34);
}

function drawTrout(ctx, len, c) {
  const h = 0.26;
  tailFin(ctx, len, c.fin, 0.13);
  dorsalFin(ctx, len, h, c.fin, 0.02, -0.14, 0.08);
  bodyPath(ctx, len, h);
  ctx.fillStyle = c.body; ctx.fill();
  bellySheen(ctx, len, h, c.belly);
  // glowing spots along the flank
  ctx.save();
  ctx.shadowColor = '#aef0f8';
  ctx.shadowBlur = len * 0.05;
  ctx.fillStyle = '#d8f6fa';
  for (let k = 0; k < 8; k++) {
    ctx.beginPath();
    ctx.arc(len * (0.24 - k * 0.08), len * (k % 2 === 0 ? -0.05 : 0.03), len * 0.016, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  pectoralFin(ctx, len, h, c.fin);
  gill(ctx, len, h, c.dot);
  eye(ctx, len, h, 0.37);
}

function drawBoot(ctx, len, c) {
  // the old boot: junk, but a well-loved one — a boot reads as a boot
  ctx.fillStyle = c.body;
  ctx.beginPath();
  ctx.moveTo(-len * 0.32, -len * 0.26);
  ctx.lineTo(len * 0.06, -len * 0.26);
  ctx.lineTo(len * 0.06, len * 0.02);
  ctx.quadraticCurveTo(len * 0.42, len * 0.06, len * 0.48, len * 0.24);
  ctx.lineTo(-len * 0.32, len * 0.24);
  ctx.closePath();
  ctx.fill();
  // cuff
  ctx.fillStyle = c.belly;
  ctx.fillRect(-len * 0.3, -len * 0.24, len * 0.34, len * 0.07);
  // laces
  ctx.strokeStyle = c.dot;
  ctx.lineWidth = len * 0.016;
  for (let k = 0; k < 3; k++) {
    ctx.beginPath();
    ctx.moveTo(-len * 0.26, -len * (0.11 - k * 0.08));
    ctx.lineTo(len * 0.0, -len * (0.06 - k * 0.08));
    ctx.stroke();
  }
  // sole
  ctx.fillStyle = c.fin;
  ctx.fillRect(-len * 0.32, len * 0.2, len * 0.8, len * 0.045);
  eye(ctx, len, 0.24, -0.12);
}

// ---------------------------------------------------------------- helpers
/** Draw a species facing right at (x, y) with pixel length `px`. */
export function drawSpecies(ctx, sp, x, y, px, angle = 0) {
  drawFishAt(ctx, sp.draw, sp.len, sp.colors, x, y, px, angle);
}

/**
 * Draw any (drawFn, len, colors) fish at (x, y), `px` pixels long, heading
 * `angle` radians. Leftward headings are mirrored rather than rotated a full
 * pi, so the fish faces the angler with its belly down, never upside-down.
 */
export function drawFishAt(ctx, drawFn, len, colors, x, y, px, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  if (Math.cos(angle) < 0) {
    // heading left: mirror, then tilt by (angle - pi)
    ctx.rotate(angle - Math.PI);
    ctx.scale(-1, 1);
  } else {
    ctx.rotate(angle);
  }
  ctx.scale(px / len, px / len);
  drawFn(ctx, len, colors);
  ctx.restore();
}

/** Weight in kg for a catch, from the species' range, given rng in [0,1). */
export function rollWeight(sp, rng) {
  const t = rng();
  // bias toward the light end with a chance of a lunker
  const bias = t * t * (0.6 + 0.4 * t);
  return sp.weight[0] + (sp.weight[1] - sp.weight[0]) * bias;
}

/** Base price, scaled by weight: heavier is worth more. */
export function valueOf(sp, weightKg) {
  return Math.max(1, Math.round(sp.value * (0.55 + 0.45 * (weightKg - sp.weight[0]) / (sp.weight[1] - sp.weight[0]))));
}
