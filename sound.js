// Small synthesized sound effects (no audio files). Respects Game.state.muted.
import Game from './game.js?v=8';

let ctx = null;
function ac() {
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; } }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

function tone(freq, dur, { type = 'sine', vol = 0.12, at = 0, slide = 0 } = {}) {
  if (Game.state.muted) return;
  const a = ac(); if (!a) return;
  const t = a.currentTime + at;
  const o = a.createOscillator(); const g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(a.destination);
  o.start(t); o.stop(t + dur + 0.05);
}

export const sfx = {
  click: () => tone(660, 0.06, { type: 'triangle', vol: 0.06 }),
  spin: () => tone(180, 0.35, { type: 'sawtooth', vol: 0.04, slide: 260 }),
  stop: (i = 0) => tone(220 + i * 30, 0.08, { type: 'square', vol: 0.05 }),
  win: (big = false) => {
    const notes = big ? [523, 659, 784, 1047, 1319] : [659, 784, 988];
    notes.forEach((f, i) => tone(f, 0.22, { type: 'triangle', vol: 0.09, at: i * 0.09 }));
  },
  jackpot: () => {
    [523, 659, 784, 1047, 784, 1047, 1319, 1568].forEach((f, i) => tone(f, 0.3, { type: 'square', vol: 0.06, at: i * 0.12 }));
  },
  drink: () => {
    tone(1800, 0.12, { type: 'sawtooth', vol: 0.03, slide: -1500 });
    [196, 175, 196].forEach((f, i) => tone(f, 0.12, { type: 'sine', vol: 0.12, at: 0.18 + i * 0.16, slide: -40 }));
  },
  error: () => tone(140, 0.18, { type: 'square', vol: 0.05 }),
  // rising hum while a reel slows down with a possible 3rd bonus card
  tease: (i = 0) => tone(300 + i * 70, 0.9, { type: 'sine', vol: 0.05, slide: 520 + i * 70 }),
};
