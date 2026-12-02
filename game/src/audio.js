// Emberglow Terrace — tiny synthesized sounds (WebAudio, no audio files).
let ctx = null;
let muted = false;

export function setMuted(m) { muted = m; }
export function ensureAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; }
  }
  if (ctx && ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, type = 'sine', vol = 0.08, when = 0) {
  if (muted) return;
  const c = ensureAudio();
  if (!c) return;
  const t0 = c.currentTime + when;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t0);
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  o.connect(g); g.connect(c.destination);
  o.start(t0); o.stop(t0 + dur + 0.05);
}

export const sfx = {
  plant() { tone(420, 0.09, 'triangle', 0.07); tone(640, 0.08, 'sine', 0.05, 0.05); },
  water() { tone(900, 0.12, 'sine', 0.04); tone(700, 0.14, 'sine', 0.04, 0.06); tone(520, 0.16, 'sine', 0.03, 0.12); },
  refill() { tone(300, 0.1, 'sine', 0.06); tone(380, 0.1, 'sine', 0.06, 0.08); tone(470, 0.12, 'sine', 0.06, 0.16); },
  harvest() { tone(660, 0.09, 'triangle', 0.07); tone(880, 0.1, 'triangle', 0.07, 0.07); },
  coin() { tone(990, 0.08, 'square', 0.035); tone(1320, 0.14, 'square', 0.035, 0.08); },
  swat() { tone(180, 0.07, 'square', 0.06); tone(120, 0.09, 'square', 0.05, 0.05); },
  buy() { tone(520, 0.08, 'triangle', 0.06); tone(780, 0.12, 'triangle', 0.06, 0.07); },
  bee() { tone(1180, 0.05, 'sine', 0.02); tone(1240, 0.05, 'sine', 0.02, 0.06); },
  bad() { tone(220, 0.16, 'sawtooth', 0.04); },
  win() { [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.22, 'triangle', 0.07, i * 0.12)); },
};
