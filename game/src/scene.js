// The canvas world: sky, day cycle, water, dock, angler, line and bobber.
// One job — draw the scene for a given state; game.js owns the state.

export const WATER_Y = 0.46; // fraction of canvas height where water starts

const SPOT_X = {
  shallows: 0.33,
  reeds: 0.56,
  deep: 0.78,
};

export function spotX(spot, w) {
  return SPOT_X[spot] * w;
}

// deterministic ripple field: a set of drifting ring sources
function ripplesFor(t, seed) {
  const out = [];
  for (let k = 0; k < 7; k++) {
    const s = Math.sin(seed * 13.7 + k * 2.399) * 0.5 + 0.5;
    const phase = (t * 0.12 + s) % 1;
    out.push({
      x: 0.15 + 0.7 * s,
      y: 0.15 + 0.6 * Math.abs(Math.sin(seed + k * 1.7)),
      r: 6 + phase * 70,
      a: (1 - phase) * 0.35,
    });
  }
  return out;
}

export function drawScene(ctx, w, h, s) {
  // s: { tod (0..1 day), t (seconds), spotsOpen, bobber {x,y,vis}, fight
  //     {species,px,x,y,angle}, tension, rodAngle, reeling, seed }
  const wy = h * WATER_Y;
  const tod = s.tod;
  const night = nightAmount(tod);
  const duskish = tod >= 0.72 && tod < 0.94; // sunset hour

  // sky: layered gradient by time of day
  const sky = ctx.createLinearGradient(0, 0, 0, wy);
  for (const [at, col] of skyStops(tod)) sky.addColorStop(at, col);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, wy);

  // stars at night
  if (night > 0.15) {
    ctx.save();
    ctx.fillStyle = '#dfe8f4';
    for (let k = 0; k < 60; k++) {
      const sx = (Math.sin(k * 12.9898 + s.seed) * 0.5 + 0.5) * w;
      const sy = (Math.sin(k * 78.233 + s.seed * 2) * 0.5 + 0.5) * wy * 0.75;
      const tw = 0.5 + 0.5 * Math.sin(s.t * 1.5 + k * 3.1);
      ctx.globalAlpha = ((night - 0.15) / 0.85) * (0.3 + 0.7 * tw);
      ctx.fillRect(sx, sy, 2, 2);
    }
    ctx.restore();
  }

  // sun or moon: arc across the sky
  const isDay = tod > 0.08 && tod < 0.92;
  const arc = Math.sin(Math.PI * clamp(isDay ? tod : nightTod(tod), 0, 1));
  const cx = w * (0.12 + (isDay ? tod : nightTod(tod)) * 0.78);
  const cy = wy * (0.86 - arc * 0.66);
  ctx.save();
  if (isDay) {
    // warm and swollen at dusk/dawn, pale and high at noon
    const warm = tod < 0.25 || tod > 0.72;
    const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, h * (warm ? 0.24 : 0.16));
    glow.addColorStop(0, warm ? 'rgba(255, 200, 130, 0.95)' : 'rgba(255, 236, 180, 0.9)');
    glow.addColorStop(0.25, warm ? 'rgba(255, 160, 100, 0.5)' : 'rgba(255, 220, 140, 0.5)');
    glow.addColorStop(1, 'rgba(255, 200, 130, 0)');
    ctx.fillStyle = glow;
    const gr = h * 0.26;
    ctx.fillRect(cx - gr, cy - gr, gr * 2, gr * 2);
    ctx.fillStyle = warm ? '#ffd9a0' : '#fff2cc';
    ctx.beginPath();
    ctx.arc(cx, cy, h * (warm ? 0.05 : 0.038), 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = 'rgba(220, 230, 245, 0.95)';
    ctx.beginPath(); ctx.arc(cx, cy, h * 0.032, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(180, 200, 225, 0.5)';
    ctx.beginPath();
    ctx.arc(cx + h * 0.012, cy - h * 0.008, h * 0.008, 0, Math.PI * 2);
    ctx.arc(cx - h * 0.01, cy + h * 0.01, h * 0.005, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // distant hills, two ranges
  const hc = mixCols(tod);
  hills(ctx, w, wy, h * 0.3, 0.55, hc.hillFar);
  hills(ctx, w, wy, h * 0.2, 0.8, hc.hillNear);

  // water
  const water = ctx.createLinearGradient(0, wy, 0, h);
  water.addColorStop(0, hc.waterTop);
  water.addColorStop(0.5, hc.waterMid);
  water.addColorStop(1, hc.waterDeep);
  ctx.fillStyle = water;
  ctx.fillRect(0, wy, w, h - wy);

  // reflection of the light body: a wide warm path on the water
  ctx.save();
  ctx.globalAlpha = duskish ? 0.3 : 0.16;
  const rw = duskish ? w * 0.06 : w * 0.012;
  const rg = ctx.createLinearGradient(cx - rw, 0, cx + rw, 0);
  const warmCol = duskish ? 'rgba(255,170,90,0.9)' : isDay ? 'rgba(255,235,170,0.9)' : 'rgba(210,225,245,0.7)';
  rg.addColorStop(0, 'rgba(255,255,255,0)');
  rg.addColorStop(0.5, warmCol);
  rg.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = rg;
  ctx.fillRect(cx - rw, wy, rw * 2, (h - wy) * (duskish ? 0.8 : 0.55));
  ctx.restore();

  // moving water bands
  ctx.save();
  ctx.globalAlpha = 0.14;
  ctx.fillStyle = '#ffffff';
  for (let k = 0; k < 5; k++) {
    const by = wy + (h - wy) * (0.08 + k * 0.2);
    const off = Math.sin(s.t * (0.5 + k * 0.15) + k * 2) * w * 0.02;
    ctx.fillRect(off - w * 0.05, by, w * 1.1, 2 + k);
  }
  ctx.restore();

  // ripples
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.5)';
  for (const r of ripplesFor(s.t, s.seed)) {
    ctx.globalAlpha = r.a * (1 - night * 0.5);
    ctx.beginPath();
    ctx.ellipse(r.x * w, wy + r.y * (h - wy), r.r * (w / 1280), r.r * 0.28, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // light glints on the water
  ctx.save();
  ctx.fillStyle = duskish ? 'rgba(255, 210, 150, 0.85)' : isDay ? 'rgba(255, 245, 200, 0.8)' : 'rgba(200, 220, 250, 0.5)';
  for (let k = 0; k < 14; k++) {
    const gx = ((k * 97.13 + Math.sin(s.t * 0.6 + k) * 30 + s.seed * 50) % w + w) % w;
    const gy = wy + ((k * 53.7) % 100) / 100 * (h - wy) * 0.4;
    const tw = Math.max(0, Math.sin(s.t * 2 + k * 2.7));
    ctx.globalAlpha = tw * (isDay ? 0.5 : 0.3);
    ctx.fillRect(gx, gy, 3, 1.5);
  }
  ctx.restore();

  // reeds near the reeds spot
  reeds(ctx, w, wy, h, s.t, s.seed, s.spotsOpen.includes('reeds'));

  // dock
  drawDock(ctx, w, h, wy, s.t);

  // angler
  drawAngler(ctx, w, h, wy, s.rodAngle, s.reeling);

  // rod line, bobber, and the fish on the line
  if (s.fight) drawFightFish(ctx, w, h, wy, s);
  if (s.bobber && s.bobber.vis) drawLineAndBobber(ctx, w, h, wy, s);
}

function drawLineAndBobber(ctx, w, h, wy, s) {
  const b = s.bobber;
  const rodTip = rodTipPos(w, h, wy, s.rodAngle);
  const bx = b.x * w;
  const by = b.y;
  // line: slight sag toward the water
  ctx.strokeStyle = 'rgba(235, 240, 250, 0.75)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(rodTip.x, rodTip.y);
  const mx = (rodTip.x + bx) / 2;
  const my = (rodTip.y + by) / 2 + (b.dip ? 0 : 14 + Math.sin(s.t * 2) * 3);
  ctx.quadraticCurveTo(mx, my, bx, by - 6);
  ctx.stroke();
  // tension color while fighting
  if (s.tension > 0.05) {
    ctx.strokeStyle = `rgba(255, ${Math.round(200 - s.tension * 160)}, 120, 0.9)`;
    ctx.lineWidth = 1.6;
    ctx.stroke();
  }
  // bobber: red top, white bottom, dips when biting
  const dip = b.dip ? 7 : Math.sin(s.t * 2.2) * 2;
  ctx.save();
  ctx.translate(bx, by + dip);
  ctx.rotate(b.dip ? 0.35 : 0);
  ctx.fillStyle = '#e05545';
  ctx.beginPath(); ctx.arc(0, -3, 6.5, Math.PI, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#f4f7fa';
  ctx.beginPath(); ctx.arc(0, -3, 6.5, 0, Math.PI); ctx.fill();
  ctx.fillStyle = '#20303f';
  ctx.fillRect(-1.4, -22, 2.8, 14);
  ctx.restore();
  if (b.exclaim) {
    ctx.save();
    ctx.fillStyle = '#ffd77a';
    ctx.strokeStyle = '#10151c';
    ctx.lineWidth = 2;
    ctx.font = 'bold 34px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('!', bx, by - 40 + Math.sin(s.t * 8) * 2);
    ctx.restore();
  }
}

function drawFightFish(ctx, w, h, wy, s) {
  const f = s.fight;
  const x = f.x * w;
  const y = f.y;
  // leader line: bobber to the fish's mouth. The fish faces the angler
  // (leftward); its nose sits 0.45*px from center along the heading.
  if (s.bobber && s.bobber.vis) {
    const mouthX = x + Math.cos(f.angle) * f.px * 0.45;
    const mouthY = y + Math.sin(f.angle) * f.px * 0.45;
    ctx.save();
    ctx.strokeStyle = 'rgba(235, 240, 250, 0.65)';
    ctx.lineWidth = 1.1;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.moveTo(s.bobber.x * w, s.bobber.y);
    ctx.quadraticCurveTo((s.bobber.x * w + mouthX) / 2, (s.bobber.y + mouthY) / 2 + 12, mouthX, mouthY);
    ctx.stroke();
    ctx.restore();
  }
  // the fish, drawn under the water with a slight veil
  ctx.save();
  ctx.globalAlpha = 0.9;
  drawFishAt(ctx, f.species.draw, f.species.len, f.species.colors, x, y, f.px, f.angle);
  ctx.restore();
  // splashes when near the surface
  if (y < wy + 34) {
    ctx.save();
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let k = 0; k < 6; k++) {
      const a = -Math.PI * (0.15 + 0.7 * (k / 5));
      const sp = 2 + Math.abs(Math.sin(s.t * 6 + k)) * 3;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * sp * 6, y + Math.sin(a) * sp * 5, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    // surface ring where it breaches
    ctx.strokeStyle = 'rgba(255,255,255,0.5)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.ellipse(x, wy + 4, 26 + Math.sin(s.t * 5) * 5, 7, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
}

// a scene-facing wrapper: (drawFn, len, colors) at (x, y), px long, rotated
export function drawFishAt(ctx, drawFn, len, colors, x, y, px, angle = 0) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);
  ctx.scale(px / len, px / len);
  drawFn(ctx, len, colors);
  ctx.restore();
}

function drawDock(ctx, w, h, wy, t) {
  const dw = w * 0.16;
  const dx = 0;
  const dy = wy + 6;
  // pilings
  ctx.fillStyle = '#3a2f26';
  for (let k = 0; k < 3; k++) {
    const px = dx + dw * (0.18 + k * 0.32);
    ctx.fillRect(px - 4, dy, 8, h * 0.16);
  }
  // planks
  ctx.fillStyle = '#7a5c40';
  ctx.fillRect(dx, dy - 10, dw, 10);
  ctx.fillStyle = '#5c422e';
  for (let k = 0; k < 6; k++) {
    ctx.fillRect(dx + k * (dw / 6) + 1, dy - 10, dw / 6 - 3, 3);
  }
  // edge highlight
  ctx.fillStyle = '#966e4a';
  ctx.fillRect(dx, dy - 10, dw, 2);
  // bucket
  ctx.fillStyle = '#4a5a66';
  ctx.fillRect(dx + dw * 0.72, dy - 26, 14, 16);
  ctx.fillStyle = '#6a7a86';
  ctx.fillRect(dx + dw * 0.72, dy - 26, 14, 3);
}

function rodTipPos(w, h, wy, angle) {
  // angler stands on the dock at (0.045w, wy-10); rod tip from angle
  const ax = w * 0.045;
  const ay = wy - 46;
  const L = w * 0.075;
  const a = -Math.PI * 0.5 + angle;
  return { x: ax + Math.cos(a) * L, y: ay + Math.sin(a) * L };
}

function drawAngler(ctx, w, h, wy, rodAngle, reeling) {
  const ax = w * 0.045;
  const ay = wy - 10;
  ctx.save();
  // silhouette
  ctx.fillStyle = '#141a22';
  // legs
  ctx.fillRect(ax - 7, ay - 26, 6, 26);
  ctx.fillRect(ax + 1, ay - 26, 6, 26);
  // body, leaning slightly forward when reeling
  ctx.save();
  ctx.translate(ax, ay - 26);
  ctx.rotate(reeling ? -0.12 : 0);
  ctx.fillRect(-8, -34, 16, 36);
  // head + hat brim
  ctx.beginPath(); ctx.arc(0, -40, 7, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-11, -45, 22, 3);
  ctx.fillRect(-5, -49, 10, 5);
  ctx.restore();
  // arm toward the rod butt
  ctx.strokeStyle = '#141a22';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(ax - 2, ay - 52);
  ctx.lineTo(ax + 10, ay - 48 + (reeling ? 3 : 0));
  ctx.stroke();
  // rod: from hands, up and out at rodAngle
  const L = w * 0.075;
  const a = -Math.PI * 0.5 + rodAngle;
  ctx.strokeStyle = '#2a2f36';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(ax + 4, ay - 48);
  ctx.lineTo(ax + 4 + Math.cos(a) * L, ay - 48 + Math.sin(a) * L);
  ctx.stroke();
  ctx.restore();
}

function hills(ctx, w, wy, amp, yBase, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(0, wy);
  for (let x = 0; x <= w; x += w / 24) {
    const n = Math.sin(x * 0.004 + yBase * 9) * 0.5 + Math.sin(x * 0.011 + yBase * 4) * 0.5;
    ctx.lineTo(x, wy - amp * yBase * (0.55 + 0.45 * n));
  }
  ctx.lineTo(w, wy);
  ctx.closePath();
  ctx.fill();
}

function reeds(ctx, w, wy, h, t, seed, open) {
  if (!open) return;
  const rx = spotX('reeds', w);
  ctx.strokeStyle = '#3d5227';
  ctx.lineWidth = 3;
  for (let k = 0; k < 12; k++) {
    const x = rx - w * 0.08 + (k / 11) * w * 0.16;
    const sway = Math.sin(t * 1.1 + k * 1.3 + seed) * 5;
    const top = wy - h * (0.1 + 0.05 * Math.abs(Math.sin(k * 2.7 + seed)));
    ctx.beginPath();
    ctx.moveTo(x, wy + 4);
    ctx.quadraticCurveTo(x + sway * 0.4, (wy + top) / 2, x + sway, top);
    ctx.stroke();
  }
}

function clamp(x, a, b) { return Math.min(b, Math.max(a, x)); }

function nightAmount(tod) {
  if (tod <= 0.08 || tod >= 0.92) return 1;
  if (tod < 0.18) return 1 - (tod - 0.08) / 0.1;
  if (tod > 0.82) return (tod - 0.82) / 0.1;
  return 0;
}

function nightTod(tod) {
  // map night to a 0..1 arc for the moon
  if (tod >= 0.92) return clamp((tod - 0.92) / 0.16, 0, 1);
  return clamp((tod + 0.08) / 0.16, 0, 1);
}

// ---------------------------------------------------------------- palettes
// All palettes have the same four stops, so blend() always pairs cleanly.

const PAL = {
  dawn: {
    sky: [[0, '#2a2a4e'], [0.4, '#8a5a6e'], [0.75, '#e8a46a'], [1, '#f4c48a']],
    waterTop: '#3a4a66', waterMid: '#26344c', waterDeep: '#131c2c',
    hillFar: '#4a4a6a', hillNear: '#2c3048',
  },
  day: {
    sky: [[0, '#7ab4e0'], [0.4, '#a8d0ea'], [0.75, '#d4e4f0'], [1, '#e8f0f4']],
    waterTop: '#4a7a9c', waterMid: '#2c5578', waterDeep: '#16344e',
    hillFar: '#7a8aa0', hillNear: '#4a6a58',
  },
  dusk: {
    sky: [[0, '#2c2448'], [0.35, '#7a4a6e'], [0.7, '#d47a5a'], [1, '#f0a860']],
    waterTop: '#8a5a5c', waterMid: '#4a3a5c', waterDeep: '#232038',
    hillFar: '#6a5a72', hillNear: '#3c3450',
  },
  night: {
    sky: [[0, '#0a0e1e'], [0.4, '#141c34'], [0.75, '#1c2440'], [1, '#232c48']],
    waterTop: '#25304a', waterMid: '#172034', waterDeep: '#0b1020',
    hillFar: '#232a3e', hillNear: '#151a2a',
  },
};

/** Blend two named palettes at t (0..1), robust to any stop mismatch. */
function blendPal(a, b, t) {
  const nb = Math.max(a.sky.length, b.sky.length);
  const sky = [];
  for (let i = 0; i < nb; i++) {
    const sa = a.sky[Math.min(i, a.sky.length - 1)];
    const sb = b.sky[Math.min(i, b.sky.length - 1)];
    const at = sa[0] + (sb[0] - sa[0]) * t;
    sky.push([at, lerpCol(sa[1], sb[1], t)]);
  }
  return {
    sky,
    waterTop: lerpCol(a.waterTop, b.waterTop, t),
    waterMid: lerpCol(a.waterMid, b.waterMid, t),
    waterDeep: lerpCol(a.waterDeep, b.waterDeep, t),
    hillFar: lerpCol(a.hillFar, b.hillFar, t),
    hillNear: lerpCol(a.hillNear, b.hillNear, t),
  };
}

function skyStops(tod) {
  return mixPal(tod).sky;
}

function mixPal(tod) {
  if (tod < 0.12) return blendPal(PAL.night, PAL.dawn, tod / 0.12);
  if (tod < 0.25) return blendPal(PAL.dawn, PAL.day, (tod - 0.12) / 0.13);
  if (tod < 0.72) return PAL.day;
  if (tod < 0.85) return blendPal(PAL.day, PAL.dusk, (tod - 0.72) / 0.13);
  if (tod < 0.94) return blendPal(PAL.dusk, PAL.night, (tod - 0.85) / 0.09);
  return PAL.night;
}

function mixCols(tod) {
  const p = mixPal(tod);
  return {
    waterTop: p.waterTop, waterMid: p.waterMid, waterDeep: p.waterDeep,
    hillFar: p.hillFar, hillNear: p.hillNear,
  };
}

function lerpCol(a, b, t) {
  const pa = hex(a), pb = hex(b);
  return `rgb(${Math.round(pa[0] + (pb[0] - pa[0]) * t)},${Math.round(pa[1] + (pb[1] - pa[1]) * t)},${Math.round(pa[2] + (pb[2] - pa[2]) * t)})`;
}

function hex(s) {
  return [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
}
