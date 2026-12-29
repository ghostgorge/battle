// 所有声音都是实时合成的，不需要音频文件。
let ac = null, master, sfx, mus, noiseBuf;
export const vol = { sfx: 0.8, music: 0.4 };

export function unlock() {
  if (ac) { if (ac.state === 'suspended') ac.resume().catch(() => {}); return; }
  const C = window.AudioContext || window.webkitAudioContext;
  if (!C) return;
  try {
    ac = new C();
    master = ac.createDynamicsCompressor(); master.connect(ac.destination);
    sfx = ac.createGain(); sfx.gain.value = vol.sfx; sfx.connect(master);
    mus = ac.createGain(); mus.gain.value = vol.music * 0.5; mus.connect(master);
    noiseBuf = ac.createBuffer(1, ac.sampleRate, ac.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    setInterval(schedule, 90);
  } catch { ac = null; }
}
/** 切到后台时停声，回来接着放 */
export function hush(on) { if (ac) (on ? ac.suspend() : ac.resume()).catch(() => {}); }
export function setVol(k, v) { vol[k] = v; if (ac) (k === 'sfx' ? sfx : mus).gain.value = k === 'sfx' ? v : v * 0.5; }

function tone(f0, f1, dur, { type = 'square', v = 0.2, at = 0, out = sfx, a = 0.004 } = {}) {
  const t = ac.currentTime + at, o = ac.createOscillator(), g = ac.createGain();
  o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  o.connect(g).connect(out); o.start(t); o.stop(t + dur + 0.02);
}
function noise(dur, { f0 = 2000, f1 = f0, q = 1, v = 0.3, at = 0, type = 'bandpass' } = {}) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; s.loop = true; s.loopStart = Math.random() * 0.5;
  b.type = type; b.Q.value = q; b.frequency.setValueAtTime(f0, t); b.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + dur);
  g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
  s.connect(b).connect(g).connect(sfx); s.start(t); s.stop(t + dur + 0.02);
}
const seq = (ns, step, o) => ns.forEach((n, i) => tone(n, n, step * 1.6, { ...o, at: i * step }));

const S = {
  swing: (v) => noise(0.14, { f0: 900, f1: 3800, q: 1.4, v: 0.28 * v }),
  spin: (v) => noise(0.26, { f0: 600, f1: 4200, q: 1.2, v: 0.36 * v }),
  mallet: (v) => noise(0.24, { f0: 300, f1: 900, q: 1, v: 0.4 * v }),
  shoot: (v, c) => { noise(0.16, { f0: 1600 + c * 1500, f1: 5200, q: 2, v: 0.26 * v }); tone(210 + c * 120, 620 + c * 300, 0.09, { type: 'triangle', v: 0.3 * v }); },
  pebble: (v) => tone(520, 240, 0.08, { type: 'triangle', v: 0.3 * v }),
  fire: (v) => { noise(0.25, { f0: 500, f1: 1800, v: 0.3 * v }); tone(180, 420, 0.16, { type: 'sawtooth', v: 0.1 * v }); },
  magic: (v) => seq([740, 988, 1318], 0.045, { type: 'sine', v: 0.2 * v }),
  hit: (v) => { noise(0.12, { f0: 1500, f1: 300, q: 0.7, v: 0.5 * v }); tone(260, 70, 0.16, { type: 'square', v: 0.24 * v }); },
  hurt: () => { tone(420, 130, 0.22, { type: 'sawtooth', v: 0.2 }); noise(0.14, { f0: 900, f1: 200, v: 0.5 }); },
  block: (v) => { tone(900, 500, 0.18, { type: 'triangle', v: 0.34 * v }); noise(0.2, { f0: 4000, f1: 2200, q: 3, v: 0.3 * v }); },
  cut: (v) => { tone(1900, 1300, 0.1, { type: 'triangle', v: 0.3 * v }); noise(0.06, { f0: 5200, q: 2, v: 0.3 * v }); },
  parry: (v) => { tone(1568, 1568, 0.3, { type: 'triangle', v: 0.34 * v }); tone(2349, 2349, 0.42, { type: 'sine', v: 0.24 * v, at: 0.03 }); noise(0.07, { f0: 6000, q: 2, v: 0.4 * v }); },
  clash: (v) => { tone(1300, 900, 0.2, { type: 'square', v: 0.12 * v }); tone(2100, 1700, 0.24, { type: 'triangle', v: 0.26 * v }); noise(0.08, { f0: 5000, v: 0.4 * v }); },
  stick: (v) => tone(200, 110, 0.07, { type: 'triangle', v: 0.3 * v }),
  arrow: () => seq([660, 990], 0.05, { type: 'triangle', v: 0.24 }),
  mend: () => seq([660, 880, 1320], 0.06, { type: 'triangle', v: 0.26 }),
  item: () => seq([523, 659, 784, 1046], 0.055, { type: 'square', v: 0.11 }),
  power: () => seq([392, 523, 659, 784, 1046, 1318], 0.06, { type: 'square', v: 0.13 }),
  crown: () => { seq([523, 1046, 659, 1318, 784, 1568], 0.07, { type: 'square', v: 0.14 }); seq([1568, 784, 1318, 659], 0.09, { type: 'triangle', v: 0.14 }); },
  slow: () => seq([392, 330, 262, 196], 0.1, { type: 'square', v: 0.13 }),
  jump: (v) => tone(300, 620, 0.12, { type: 'square', v: 0.09 * v }),
  bounce: (v) => { tone(200, 900, 0.22, { type: 'sine', v: 0.34 * v }); },
  land: (v) => tone(140, 70, 0.06, { type: 'triangle', v: 0.2 * v }),
  boom: (v) => { noise(0.6, { type: 'lowpass', f0: 1800, f1: 80, q: 0.6, v: 0.95 * v }); tone(140, 32, 0.45, { type: 'sine', v: 0.7 * v }); },
  crate: (v) => { noise(0.14, { f0: 900, f1: 350, v: 0.5 * v }); tone(180, 90, 0.1, { type: 'square', v: 0.14 * v }); },
  grass: (v) => noise(0.16, { f0: 3500, f1: 5500, q: 0.8, v: 0.14 * v }),
  rustle: (v) => noise(0.1, { f0: 4200, f1: 3000, q: 0.8, v: 0.1 * v }),
  zap: (v) => { for (let i = 0; i < 4; i++) tone(1500 + Math.random() * 900, 140, 0.06, { type: 'sawtooth', v: 0.16 * v, at: i * 0.045 }); },
  slip: (v) => tone(1000, 180, 0.4, { type: 'sine', v: 0.3 * v }),
  frozen: (v) => seq([2093, 1760, 2637], 0.05, { type: 'triangle', v: 0.2 * v }),
  chick: (v) => { tone(900, 1500, 0.08, { type: 'square', v: 0.12 * v }); tone(1000, 1700, 0.09, { type: 'square', v: 0.12 * v, at: 0.13 }); },
  swap: (v) => { tone(300, 1400, 0.16, { type: 'sine', v: 0.3 * v }); tone(1400, 300, 0.18, { type: 'sine', v: 0.3 * v, at: 0.1 }); },
  heal: (v) => seq([659, 784, 988, 1318], 0.07, { type: 'sine', v: 0.24 * v }),
  ko: (v) => { seq([784, 988, 1175, 1568], 0.06, { type: 'square', v: 0.14 * v }); },
  out: () => seq([523, 440, 349, 262, 196], 0.09, { type: 'square', v: 0.14 }),
  pop: (v) => { tone(400, 900, 0.1, { type: 'sine', v: 0.4 * v }); noise(0.18, { f0: 1200, f1: 2600, v: 0.3 * v }); },
  count: () => tone(660, 660, 0.12, { type: 'square', v: 0.16 }),
  go: () => tone(1320, 1320, 0.35, { type: 'square', v: 0.16 }),
  beep: () => tone(1760, 1760, 0.07, { type: 'square', v: 0.14 }),
  alarm: () => seq([880, 660, 880, 660], 0.13, { type: 'square', v: 0.14 }),
  win: () => { seq([523, 523, 523, 698, 880, 1046, 880, 1046], 0.13, { type: 'square', v: 0.15 }); seq([262, 262, 262, 349, 440, 523, 440, 523], 0.13, { type: 'triangle', v: 0.2 }); },
  lose: () => seq([440, 392, 349, 330, 262], 0.17, { type: 'triangle', v: 0.24 }),
  click: () => tone(700, 900, 0.05, { type: 'square', v: 0.1 }),
  fail: () => seq([220, 180], 0.09, { type: 'square', v: 0.12 }),
};
const lastAt = {};
export function play(k, v = 1, a = 0) {
  if (!ac || v < 0.04 || vol.sfx <= 0) return;
  const t = ac.currentTime;
  if (t - (lastAt[k] || -1) < 0.03) return; // 同一瞬间不叠加
  lastAt[k] = t;
  S[k]?.(v, a);
}

// ───────────── 背景音乐：按地图换音阶和速度的小循环 ─────────────
const SONGS = {
  menu: { bpm: 104, root: 60, scale: [0, 2, 4, 7, 9], prog: [0, 9, 5, 7], lead: 'triangle' },
  meadow: { bpm: 122, root: 60, scale: [0, 2, 4, 7, 9], prog: [0, 7, 9, 5], lead: 'square' },
  desert: { bpm: 114, root: 57, scale: [0, 1, 4, 5, 7, 8, 10], prog: [0, 1, 0, 5], lead: 'square' },
  snow: { bpm: 108, root: 65, scale: [0, 2, 4, 7, 9, 11], prog: [0, 5, 9, 7], lead: 'triangle' },
  forest: { bpm: 118, root: 62, scale: [0, 2, 3, 7, 9], prog: [0, 5, 0, 7], lead: 'square' },
  dojo: { bpm: 126, root: 62, scale: [0, 2, 5, 7, 9], prog: [0, 0, 5, 7], lead: 'triangle' },
};
let song = null, step = 0, next = 0, mel = [], fast = 1;
const hz = (n) => 440 * 2 ** ((n - 69) / 12);
export function music(id) {
  if (song === SONGS[id]) return;
  song = SONGS[id] || null; step = 0; fast = 1;
  if (!song) return;
  // 两句旋律：第二句是第一句的变化，听起来像一首歌而不是乱弹
  let p = 4; const a = [];
  let s = [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) >>> 0, 7);
  const r = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
  for (let i = 0; i < 16; i++) { p = Math.max(0, Math.min(9, p + Math.round((r() - 0.5) * 4))); a.push(i % 4 === 0 || r() < 0.52 ? p : null); }
  mel = [...a, ...a.map((n, i) => (i < 12 ? n : n === null ? null : Math.max(0, n - 2 + (i % 3)))), ...a, ...a.map((n, i) => (i > 7 && n !== null ? Math.min(9, n + 1) : n))];
  if (ac) next = ac.currentTime + 0.1;
}
export function tempo(f) { fast = f; }
function schedule() {
  if (!song || vol.music <= 0 || ac.state !== 'running') return;
  if (next < ac.currentTime - 0.5) next = ac.currentTime + 0.05;
  const d = 60 / (song.bpm * fast) / 4;
  while (next < ac.currentTime + 0.28) {
    const at = next - ac.currentTime, i = step % 64, bar = Math.floor(i / 16), ch = song.prog[bar], N = song.scale.length;
    if (i % 2 === 0) { const n = mel[(i / 2 + (Math.floor(step / 64) % 2) * 32) % mel.length]; if (n !== null && n !== undefined) tone(hz(song.root + 12 + song.scale[n % N] + 12 * Math.floor(n / N)), hz(song.root + 12 + song.scale[n % N] + 12 * Math.floor(n / N)), d * 2.6, { type: song.lead, v: song.lead === 'square' ? 0.1 : 0.22, at, out: mus }); }
    if (i % 4 === 0) tone(hz(song.root - 24 + ch + (i % 8 === 4 ? 7 : 0)), hz(song.root - 24 + ch), d * 2.8, { type: 'triangle', v: 0.34, at, out: mus });
    if (i % 4 === 2) for (const k of [0, 4, 7]) tone(hz(song.root + ch + k), hz(song.root + ch + k), d * 1.2, { type: 'sine', v: 0.07, at, out: mus });
    if (i % 8 === 4) drum(at, 2400, 0.12); else if (i % 8 === 0) tone(130, 45, 0.12, { type: 'sine', v: 0.4, at, out: mus });
    if (i % 2 === 1) drum(at, 7000, 0.05);
    step++; next += d;
  }
}
function drum(at, f, v) {
  const t = ac.currentTime + at, s = ac.createBufferSource(), b = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; b.type = 'highpass'; b.frequency.value = f; g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0008, t + 0.07);
  s.connect(b).connect(g).connect(mus); s.start(t); s.stop(t + 0.08);
}
