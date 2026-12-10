// Synthesized sound effects (no audio assets needed).
let ctx = null, master = null, noise = null, vol = 0.6;

export function init() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
  ctx = new (window.AudioContext || window.webkitAudioContext)();
  master = ctx.createGain(); master.gain.value = vol; master.connect(ctx.destination);
  const len = ctx.sampleRate * 0.8;
  noise = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = noise.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
}
export function setVolume(v) { vol = v; if (master) master.gain.value = v; }

const SHOT = {
  ar: { f: 2200, dur: 0.16, thump: 120, v: 0.5 },
  smg: { f: 2800, dur: 0.1, thump: 150, v: 0.4 },
  sg: { f: 1200, dur: 0.34, thump: 70, v: 0.75 },
  sr: { f: 1000, dur: 0.55, thump: 55, v: 0.85 },
  pi: { f: 3000, dur: 0.12, thump: 170, v: 0.42 },
};

export function shot(kind, gain = 1, pan = 0) {
  if (!ctx || gain < 0.01) return;
  const s = SHOT[kind] || SHOT.ar, t = ctx.currentTime;
  const p = ctx.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(master);
  const src = ctx.createBufferSource(); src.buffer = noise;
  const flt = ctx.createBiquadFilter(); flt.type = 'lowpass';
  flt.frequency.setValueAtTime(s.f * 2, t); flt.frequency.exponentialRampToValueAtTime(s.f * 0.25, t + s.dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(s.v * gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + s.dur);
  src.connect(flt).connect(g).connect(p); src.start(t, Math.random() * 0.2); src.stop(t + s.dur + 0.05);
  const o = ctx.createOscillator(); o.type = 'sine';
  o.frequency.setValueAtTime(s.thump, t); o.frequency.exponentialRampToValueAtTime(30, t + s.dur * 0.8);
  const og = ctx.createGain(); og.gain.setValueAtTime(0.7 * s.v * gain, t); og.gain.exponentialRampToValueAtTime(0.001, t + s.dur * 0.8);
  o.connect(og).connect(p); o.start(t); o.stop(t + s.dur);
}

function tone(freq, dur, type = 'sine', v = 0.2, endFreq = null, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(freq, t);
  if (endFreq) o.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
  const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(master); o.start(t); o.stop(t + dur + 0.02);
}
function burst(freq, dur, v, delay = 0) {
  if (!ctx) return;
  const t = ctx.currentTime + delay;
  const src = ctx.createBufferSource(); src.buffer = noise;
  const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = 2;
  const g = ctx.createGain(); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(f).connect(g).connect(master); src.start(t, Math.random() * 0.3); src.stop(t + dur + 0.02);
}

export const hit = () => tone(1700, 0.05, 'square', 0.06);
export const headshot = () => { tone(2400, 0.06, 'square', 0.08); burst(5000, 0.05, 0.25); };
export const kill = () => { tone(880, 0.09, 'triangle', 0.25); tone(1320, 0.14, 'triangle', 0.25, null, 0.07); };
export const reload = (dur = 1.8) => { burst(2500, 0.05, 0.3); burst(1800, 0.06, 0.35, dur * 0.45); burst(3200, 0.05, 0.35, dur * 0.85); };
export const empty = () => burst(4000, 0.03, 0.2);
export const hurt = () => tone(180, 0.18, 'sawtooth', 0.12, 70);
export const step = (v = 0.12) => burst(300 + Math.random() * 120, 0.07, v);
export const jump = () => burst(500, 0.08, 0.1);
export const spawn = () => { tone(440, 0.12, 'sine', 0.15, 880); };
export const swap = () => burst(2200, 0.04, 0.2);
