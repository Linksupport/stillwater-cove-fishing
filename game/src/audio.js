// WebAudio-synthesized sounds: cast whoosh, plop, bite blip, reel clicks,
// splash, coin. Starts on first gesture; mute toggle.

let ctx = null;
let muted = false;

function ac() {
  if (ctx === null) ctx = new (window.AudioContext || window.webkitAudioContext)();
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

export function setMuted(m) { muted = m; }
export function isMuted() { return muted; }

function env(node, t0, a, peak, d) {
  const g = ac().createGain();
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(peak, t0 + a);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  node.connect(g);
  g.connect(ac().destination);
  return g;
}

function tone(freq, type, t0, a, peak, d, glideTo) {
  const o = ac().createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t0);
  if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, t0 + a + d);
  env(o, t0, a, peak, d);
  o.start(t0);
  o.stop(t0 + a + d + 0.05);
}

function noise(t0, dur, peak, filterFreq, q = 1) {
  const len = Math.max(1, Math.floor(ac().sampleRate * dur));
  const buf = ac().createBuffer(1, len, ac().sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  const src = ac().createBufferSource();
  src.buffer = buf;
  const f = ac().createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = filterFreq;
  f.Q.value = q;
  src.connect(f);
  env(f, t0, 0.01, peak, dur);
  src.start(t0);
  src.stop(t0 + dur + 0.05);
}

export function play(name) {
  if (muted || ctx === null) return; // silent until first gesture initializes
  const t = ac().currentTime;
  switch (name) {
    case 'cast': // whoosh: filtered noise sweeping up
      noise(t, 0.35, 0.25, 900, 2);
      noise(t + 0.05, 0.3, 0.15, 1800, 2);
      break;
    case 'plop': // bobber lands: low sine drop + tiny splash
      tone(320, 'sine', t, 0.005, 0.5, 0.12, 90);
      noise(t, 0.08, 0.12, 2400, 1);
      break;
    case 'bite': // sharp double blip
      tone(880, 'square', t, 0.005, 0.22, 0.06);
      tone(1245, 'square', t + 0.09, 0.005, 0.22, 0.08);
      break;
    case 'reel': // ratchet click
      noise(t, 0.03, 0.16, 3200, 6);
      tone(1400, 'square', t, 0.002, 0.08, 0.02);
      break;
    case 'tension': // warning creak
      tone(180, 'sawtooth', t, 0.01, 0.12, 0.18, 140);
      break;
    case 'snap': // line breaks
      noise(t, 0.2, 0.5, 5000, 1);
      tone(600, 'triangle', t, 0.005, 0.3, 0.2, 120);
      break;
    case 'splash': // fish lands
      noise(t, 0.25, 0.4, 900, 1);
      noise(t + 0.08, 0.3, 0.25, 2600, 1);
      break;
    case 'coin': // bright arpeggio
      tone(988, 'triangle', t, 0.005, 0.25, 0.09);
      tone(1319, 'triangle', t + 0.07, 0.005, 0.25, 0.12);
      tone(1568, 'triangle', t + 0.14, 0.005, 0.2, 0.16);
      break;
    case 'fail': // escaped: descending minor
      tone(392, 'triangle', t, 0.005, 0.2, 0.12, 370);
      tone(311, 'triangle', t + 0.12, 0.005, 0.2, 0.2, 290);
      break;
    case 'buy': // purchase: two-note
      tone(660, 'triangle', t, 0.005, 0.2, 0.08);
      tone(880, 'triangle', t + 0.06, 0.005, 0.2, 0.12);
      break;
    case 'dusk': // day ends: soft chime
      tone(523, 'sine', t, 0.02, 0.15, 0.6);
      tone(784, 'sine', t + 0.25, 0.02, 0.12, 0.7);
      break;
  }
}

export function ensureAudio() { ac(); }
