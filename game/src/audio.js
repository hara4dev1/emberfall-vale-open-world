// audio.js — tiny synthesized chimes; no files, no network.
let ctx = null;
export function wakeAudio() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { ctx = null; } }
  if (ctx && ctx.state === "suspended") ctx.resume();
}
function tone(freq, at, dur, type = "sine", gain = 0.12) {
  if (!ctx) return;
  const osc = ctx.createOscillator(), g = ctx.createGain();
  osc.type = type; osc.frequency.value = freq;
  g.gain.setValueAtTime(gain, ctx.currentTime + at);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(ctx.currentTime + at); osc.stop(ctx.currentTime + at + dur);
}
export const chime = () => { tone(880, 0, 0.18); tone(1318, 0.07, 0.22); };
export const coinSound = () => tone(1568, 0, 0.12, "triangle", 0.09);
export const questSound = () => [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.11, 0.3, "triangle"));
export const thud = () => tone(110, 0, 0.2, "sine", 0.2);
