// Tamamen sentezlenmiş sesler: silindir ateşlemelerinden motor döngüsü, lastik, rüzgâr, çarpma.
import { clamp } from './physics.js';
const BASE = 3000; // döngünün kaydedildiği devir

export class Audio {
  constructor() { this.ctx = null; this.vol = .7; this.loops = {}; }
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = this.vol; const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; this.master.connect(comp).connect(c.destination);
      const b = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  engineBuffer(cyl) {
    if (this.loops[cyl]) return this.loops[cyl];
    const c = this.ctx, sr = c.sampleRate, cyc = 60 / BASE * 2, N = 6, len = Math.round(sr * cyc * N), b = c.createBuffer(1, len, sr), d = b.getChannelData(0);
    const amp = Array.from({ length: cyl }, (_, i) => 1 - (cyl === 8 ? [0, .35, .1, .3, 0, .25, .15, .4][i] : ((i * 7) % 3) * .09)), off = Array.from({ length: cyl }, (_, i) => (cyl === 8 ? [0, .012, 0, -.012, 0, .012, 0, -.01][i] : 0));
    for (let k = 0; k < N; k++) for (let i = 0; i < cyl; i++) {
      const t0 = ((k + (i / cyl) + off[i]) * cyc * sr + len) % len, a = amp[i] * (.92 + Math.random() * .16), f1 = cyl === 8 ? 95 : 135, f2 = cyl >= 10 ? 620 : 390;
      for (let j = 0; j < sr * .03; j++) { const t = j / sr, e = Math.exp(-t * 130), y = a * (Math.sin(6.283 * f1 * t) * e + .55 * Math.sin(6.283 * f2 * t + .4) * Math.exp(-t * 210) + .22 * (Math.random() - .5) * Math.exp(-t * 320)); d[Math.floor(t0 + j) % len] += y; }
    }
    let m = 0; for (const v of d) m = Math.max(m, Math.abs(v)); for (let i = 0; i < len; i++) d[i] = Math.tanh(d[i] / m * 1.9) * .8; return (this.loops[cyl] = b);
  }
  loop(buf, type, f, q = .7) { const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(l).connect(g).connect(this.master); s.start(0, Math.random()); return { s, l, g }; }
  startRace(cars, playerIdx) {
    this.stop(); if (!this.ctx) return; const c = this.ctx;
    this.eng = cars.map((e, i) => { const o = this.loop(this.engineBuffer(e.car.cyl), 'lowpass', 1200, 1.2); o.g.disconnect(); o.pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(); o.g.connect(o.pan).connect(this.master); o.me = i === playerIdx; return o; });
    this.skid = this.loop(this.noise, 'bandpass', 950, 7); this.skid2 = this.loop(this.noise, 'bandpass', 1500, 11); this.wind = this.loop(this.noise, 'lowpass', 500); this.rumble = this.loop(this.noise, 'lowpass', 140, 2);
    if (cars[playerIdx].car.shape === 'turbo') this.turbo = this.loop(this.noise, 'bandpass', 3000, 14);
  }
  update(states, me, cam) {
    if (!this.eng) return; const t = this.ctx.currentTime, set = (p, v) => p.setTargetAtTime(v, t, .03);
    states.forEach((s, i) => {
      const o = this.eng[i]; if (!o) return; const dx = s.x - cam.x, dz = s.z - cam.z, d = Math.hypot(dx, dz, (s.y || 0) - cam.y), near = i === me ? clamp(1.25 - d / 60, .12, 1) : clamp(9 / (d + 6), 0, .8) * (d < 160 ? 1 : 0);
      const dop = 1 - clamp(((dx * s.vx + dz * s.vz) / (d + 1)) / 343, -.25, .25) * (i === me ? .3 : 1);
      set(o.s.playbackRate, clamp(s.rpm / BASE * dop, .2, 4)); set(o.l.frequency, 350 + s.rpm * .22 + s.throttle * (1400 + s.rpm * .55)); set(o.g.gain, near * (.16 + s.throttle * .34) * (i === me ? .8 : .7)); if (o.pan.pan) set(o.pan.pan, i === me ? 0 : clamp((dx * cam.rx + dz * cam.rz) / (d + 3), -.9, .9));
    });
    const s = states[me], sk = clamp((s.slip - 1) * .8, 0, 1) * (s.speed > 3 ? 1 : 0);
    set(this.skid.g.gain, s.dirt ? 0 : sk * .5); set(this.skid.l.frequency, 780 + sk * 260 + s.speed * 3); set(this.skid2.g.gain, s.dirt ? 0 : sk * sk * .35);
    set(this.wind.g.gain, clamp((s.speed / 80) ** 2, 0, 1) * .28); set(this.wind.l.frequency, 300 + s.speed * 10); set(this.rumble.g.gain, (s.dirt ? .9 : s.kerb ? .7 : .06) * clamp(s.speed / 25, 0, 1));
    if (this.turbo) { set(this.turbo.g.gain, s.throttle * clamp((s.rpm - 2500) / 4000, 0, 1) * .16); set(this.turbo.l.frequency, 1800 + s.rpm * .55); }
  }
  hit(v) { if (!this.ctx) return; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(), l = c.createBiquadFilter(); s.buffer = this.noise; l.type = 'lowpass'; l.frequency.value = 300 + v * 160; g.gain.value = clamp(v / 7, .08, .9); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + .28); s.connect(l).connect(g).connect(this.master); s.start(0, Math.random(), .3); }
  beep(f, d = .12, v = .18) { if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + d); o.connect(g).connect(this.master); o.start(); o.stop(c.currentTime + d); }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : this.vol; }
  stop() { for (const o of [...(this.eng || []), this.skid, this.skid2, this.wind, this.rumble, this.turbo]) if (o) { try { o.s.stop(); } catch { /* zaten durmuş */ } o.g.disconnect(); o.pan?.disconnect(); } this.eng = this.skid = this.skid2 = this.wind = this.rumble = this.turbo = null; }
}
