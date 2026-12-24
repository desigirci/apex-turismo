// Ses: enginesynth.js'in ürettiği motor döngüleri, turbo, lastik, zemin, rüzgâr, tribün ve çarpma sesleri. Kayıt dosyası yoktur.
import { clamp } from './physics.js';
import { VOICE, engineLoop, rpmPoints } from './enginesynth.js';

const SR = 32000;
export class Audio {
  constructor() { this.ctx = null; this.vol = .7; this.cache = {}; }
  unlock() {
    if (!this.ctx) {
      const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
      const c = this.ctx = new C(); this.master = c.createGain(); this.master.gain.value = this.vol; const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 5; comp.attack.value = .004; comp.release.value = .16; this.master.connect(comp).connect(c.destination);
      this.noise = this.make(2, (d) => { for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; });
      // Çakıl/çim: seyrek taneler; bordür: düzenli darbeler; tribün: dalgalanan insan uğultusu
      this.gravel = this.make(1.7, (d, sr) => { for (let k = 0; k < 900; k++) { const t = Math.floor(Math.random() * d.length), a = Math.random() ** 3 * .9, f = 500 + Math.random() * 2600, L = sr * (.002 + Math.random() * .006); for (let j = 0; j < L * 4; j++) d[(t + j) % d.length] += a * Math.sin(6.283 * f * j / sr) * Math.exp(-j / L); } });
      this.thump = this.make(1, (d, sr) => { for (let k = 0; k < 10; k++) { const t = Math.floor(k / 10 * d.length); for (let j = 0; j < sr * .09; j++) { const u = j / sr; d[(t + j) % d.length] += (Math.sin(6.283 * 72 * u) * Math.exp(-u * 60) + (Math.random() - .5) * .5 * Math.exp(-u * 160)) * (k % 2 ? .8 : 1); } } });
      this.crowdB = this.make(6, (d, sr) => { const n = d.length; for (let k = 0; k < 130; k++) { const f = 190 + Math.random() * 420, t0 = Math.random() * n, L = sr * (.25 + Math.random() * .9), a = .02 + Math.random() * .05, vib = 4 + Math.random() * 3; let ph = 0; for (let j = 0; j < L; j++) { const u = j / L; ph += 6.283 * f * (1 + .05 * Math.sin(6.283 * vib * j / sr) - u * .12) / sr; const e = Math.sin(Math.PI * u) ** 2; d[Math.floor(t0 + j) % n] += a * e * (Math.sin(ph) + .6 * Math.sin(2 * ph + 1) + .5 * Math.sin(3 * ph) + .25 * Math.sin(5 * ph)); } } let l = 0; for (let i = 0; i < n; i++) { l += (Math.random() * 2 - 1 - l) * .12; d[i] += l * .10 * (1 + .4 * Math.sin(6.283 * i / n * 2)); } });
      const ir = c.createBuffer(2, c.sampleRate * .9, c.sampleRate); for (let q = 0; q < 2; q++) { const d = ir.getChannelData(q); let l = 0; for (let i = 0; i < d.length; i++) { const t = i / c.sampleRate; l += ((Math.random() * 2 - 1) - l) * .4; d[i] = t < .012 ? 0 : l * Math.exp(-t * 7); } for (const [t, a] of [[.019, .5], [.034, .38], [.057, .26]]) d[Math.floor((t + q * .003) * c.sampleRate)] += a; }
      this.verb = c.createConvolver(); this.verb.buffer = ir; this.wet = c.createGain(); this.wet.gain.value = .12; this.verb.connect(this.wet).connect(this.master); this.bus = c.createGain(); this.bus.connect(this.master); this.bus.connect(this.verb);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume();
  }
  make(sec, fill) { const c = this.ctx, b = c.createBuffer(1, Math.floor(c.sampleRate * sec), c.sampleRate); fill(b.getChannelData(0), c.sampleRate); return b; }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  loop(buf, type, f, q = .7, dest = this.master, offset = Math.random()) { const c = this.ctx, s = c.createBufferSource(); s.buffer = buf; s.loop = true; const l = c.createBiquadFilter(); l.type = type; l.frequency.value = f; l.Q.value = q; const g = c.createGain(); g.gain.value = 0; s.connect(l).connect(g).connect(dest); s.start(0, offset); return { s, l, g }; }
  bank(id, k, loads) {
    const key = id + k + loads.length; if (this.cache[key]) return this.cache[key]; const v = VOICE[id] || VOICE.marti, pts = rpmPoints(v, k);
    return (this.cache[key] = { v, pts, bufs: loads.map((ld) => pts.map((r) => { const d = engineLoop(v, r, ld, SR, k > 3 ? .8 : .5), b = this.ctx.createBuffer(1, d.length, SR); b.copyToChannel(d, 0); return b; })) });
  }
  /** Tüm katmanlar aynı anda, çevrim başından başlar; hız oranları devre bağlı olduğundan geçişlerde faz kilitli kalır. */
  engine(id, me) {
    const c = this.ctx, B = this.bank(id, me ? 5 : 3, me ? [0, 1] : [1]), f = c.createBiquadFilter(), g = c.createGain(), pan = c.createStereoPanner ? c.createStereoPanner() : c.createGain(), t = c.currentTime + .05; f.type = 'lowpass'; f.Q.value = .6; f.frequency.value = 2000; g.gain.value = 0; f.connect(g).connect(pan).connect(this.bus);
    const src = B.bufs.map((row) => row.map((b) => { const s = c.createBufferSource(), a = c.createGain(); s.buffer = b; s.loop = true; a.gain.value = 0; s.connect(a).connect(f); s.start(t); return { s, a }; })); return { B, src, f, g, pan, me };
  }
  startRace(cars, playerIdx, info = {}) {
    this.stop(); if (!this.ctx) return; const v = VOICE[cars[playerIdx].car.id] || VOICE.marti; this.info = info; this.wet.gain.value = info.city ? .30 : .10;
    this.eng = cars.map((e, i) => this.engine(e.car.id, i === playerIdx));
    this.skid = this.loop(this.noise, 'bandpass', 950, 9); this.skid2 = this.loop(this.noise, 'bandpass', 1480, 14); this.skid3 = this.loop(this.noise, 'bandpass', 2300, 10); this.wind = this.loop(this.noise, 'bandpass', 500, .5); this.road = this.loop(this.noise, 'lowpass', 260, .8); this.dirt = this.loop(this.gravel, 'highpass', 220); this.dirtLow = this.loop(this.noise, 'lowpass', 120, 1.5); this.kerbL = this.loop(this.thump, 'lowpass', 900);
    this.crowd = this.loop(this.crowdB, 'lowpass', 2200);
    if (v.turbo) { this.turbo = this.loop(this.noise, 'bandpass', 3000, 16); const o = this.ctx.createOscillator(), g = this.ctx.createGain(); o.type = 'sine'; g.gain.value = 0; o.connect(g).connect(this.master); o.start(); this.whis = { s: o, g }; }
    if (v.whine) { const o = this.ctx.createOscillator(), g = this.ctx.createGain(), l = this.ctx.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 3800; o.type = 'triangle'; g.gain.value = 0; o.connect(l).connect(g).connect(this.master); o.start(); this.whine = { s: o, g }; }
    this.spool = 0; this.pt = 0; this.pg = 1; this.popT = 0; this.last = this.ctx.currentTime; this.v = v;
  }
  update(states, me, cam) {
    if (!this.eng) return; const t = this.ctx.currentTime, dt = clamp(t - this.last, 0, .1), set = (p, v, k = .03) => p.setTargetAtTime(v, t, k); this.last = t;
    states.forEach((s, i) => {
      const o = this.eng[i]; if (!o) return; const mine = i === me, dx = s.x - cam.x, dz = s.z - cam.z, d = Math.hypot(dx, dz, (s.y || 0) - cam.y), near = mine ? clamp(1.25 - d / 60, .12, 1) : clamp(9 / (d + 6), 0, .8) * (d < 170 ? 1 : 0);
      const dop = 1 - clamp(((dx * s.vx + dz * s.vz) / (d + 1)) / 343, -.25, .25) * (mine ? .3 : 1), P = o.B.pts, r = Math.max(700, s.rpm), th = s.cut ? .05 : s.throttle; let a = 0; while (a < P.length - 2 && r > P[a + 1]) a++;
      const u = clamp(Math.log(r / P[a]) / Math.log(P[a + 1] / P[a]), 0, 1), load = clamp(th * 1.15, 0, 1), on = Math.sin(load * Math.PI / 2), off = Math.cos(load * Math.PI / 2);
      o.src.forEach((row, L) => row.forEach((q, j) => { set(q.s.playbackRate, clamp(r / P[j] * dop, .1, 8), .025); const w = j === a ? 1 - u : j === a + 1 ? u : 0; set(q.a.gain, w * (o.src.length === 1 ? .45 + .55 * load : L ? on : off * .95), .025); }));
      const rn = r / o.B.v.max; set(o.f.frequency, mine ? 1500 + rn * 5200 + load * 6000 : (700 + rn * 2200 + load * 3500) * clamp(26 / (d + 8), .25, 1.4)); set(o.g.gain, near * (mine ? .95 : .8) * (.34 + rn * .42 + load * .3)); if (o.pan.pan) set(o.pan.pan, mine ? 0 : clamp((dx * cam.rx + dz * cam.rz) / (d + 3), -.9, .9));
    });
    const s = states[me], v = this.v, rn = s.rpm / v.max, fast = clamp(s.speed / 25, 0, 1);
    // Vites, gaz kesme patlamaları, turbo boşaltma
    if (s.gear !== undefined && s.gear !== this.pg) { if (s.gear > this.pg && rn > .55 && v.muff < .5) this.pop(.32 + v.rasp * .25); this.pg = s.gear; }
    this.popT -= dt; if (s.throttle < .08 && rn > .5 && v.muff < .62 && this.popT <= 0 && s.speed > 8) { this.popT = .05 + Math.random() * .26; if (Math.random() < .55) this.pop((.10 + Math.random() * .22) * (1 - v.muff)); }
    if (this.turbo) { const tg = s.throttle * clamp((rn - .25) / .4, 0, 1); this.spool += (tg - this.spool) * (1 - Math.exp(-dt * (tg > this.spool ? 2.6 : 5))); if (this.pt > .6 && s.throttle < .3 && this.spool > .45) { this.blow(this.spool * v.turbo); this.spool *= .3; }
      set(this.turbo.g.gain, this.spool * .10 * v.turbo); set(this.turbo.l.frequency, 2200 + this.spool * 4200); set(this.whis.g.gain, this.spool ** 2 * .014 * v.turbo); set(this.whis.s.frequency, 3200 + this.spool * 5200); }
    this.pt = Math.max(s.throttle, this.pt - dt * 4); if (this.whine) { set(this.whine.s.frequency, 120 + s.speed * 21); set(this.whine.g.gain, clamp(s.speed / 40, 0, 1) * (.012 + s.throttle * .022)); }
    // Lastik: tutunma sınırında tiz bir ıslık, tam kaymada kalın ve pürüzlü
    const sk = clamp((s.slip - .95) * .8, 0, 1) * (s.speed > 3 ? 1 : 0) * (s.dirt ? 0 : 1), wob = Math.sin(t * 23) * 30 + Math.sin(t * 37) * 22; set(this.skid.g.gain, sk * .55); set(this.skid.l.frequency, 1060 - sk * 260 + s.speed * 2.5 + wob); set(this.skid2.g.gain, sk * (1 - sk * .5) * .55); set(this.skid2.l.frequency, 1620 - sk * 330 + s.speed * 3 + wob * 1.5); set(this.skid3.g.gain, sk * sk * .16);
    set(this.wind.g.gain, clamp((s.speed / 80) ** 2, 0, 1) * .34); set(this.wind.l.frequency, 280 + s.speed * 11 + Math.sin(t * 1.7) * 40); set(this.road.g.gain, fast * (.10 + s.speed / 80 * .16)); set(this.road.l.frequency, 180 + s.speed * 6);
    set(this.dirt.g.gain, s.dirt ? fast * .55 : 0); set(this.dirt.s.playbackRate, .6 + s.speed / 45); set(this.dirtLow.g.gain, s.dirt ? fast * .9 : 0); set(this.kerbL.g.gain, s.kerb ? fast * 1.1 : 0, .015); set(this.kerbL.s.playbackRate, clamp(s.speed / 9, .3, 6));
    const I = this.info, cd = I.x === undefined ? 1e9 : Math.hypot(cam.x - I.x, cam.z - I.z); set(this.crowd.g.gain, clamp(1.2 - cd / 150, 0, 1) * .34, .2);
  }
  burst(f, q, type, g0, dur, f1 = f) { const c = this.ctx, s = c.createBufferSource(), l = c.createBiquadFilter(), g = c.createGain(), t = c.currentTime; s.buffer = this.noise; l.type = type; l.Q.value = q; l.frequency.setValueAtTime(f, t); l.frequency.exponentialRampToValueAtTime(f1, t + dur); g.gain.setValueAtTime(g0, t); g.gain.exponentialRampToValueAtTime(.001, t + dur); s.connect(l).connect(g).connect(this.bus); s.start(t, Math.random(), dur + .05); }
  pop(v) { this.burst(1500, .8, 'lowpass', v, .07, 300); this.burst(130, 3, 'bandpass', v * 2, .09, 70); }
  blow(v) { this.burst(5200, 1.1, 'bandpass', .30 * v, .34, 1500); }
  hit(v) { if (!this.ctx) return; const k = clamp(v / 7, .08, .9); this.burst(300 + v * 160, .7, 'lowpass', k, .28, 120); if (v > 1.5) { this.burst(2400, 5, 'bandpass', k * .5, .16, 1700); this.burst(950, 7, 'bandpass', k * .6, .22, 800); } }
  beep(f, d = .12, v = .18) { if (!this.ctx) return; const c = this.ctx, o = c.createOscillator(), g = c.createGain(); o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(v, c.currentTime); g.gain.exponentialRampToValueAtTime(.001, c.currentTime + d); o.connect(g).connect(this.master); o.start(); o.stop(c.currentTime + d); }
  mute(m) { if (this.master) this.master.gain.value = m ? 0 : this.vol; }
  stop() {
    const kill = (s) => { try { s.stop(); } catch { /* zaten durmuş */ } s.disconnect(); };
    for (const o of this.eng || []) { o.src.flat().forEach((q) => kill(q.s)); o.pan.disconnect(); }
    for (const k of ['skid', 'skid2', 'skid3', 'wind', 'road', 'dirt', 'dirtLow', 'kerbL', 'crowd', 'turbo', 'whis', 'whine']) { if (this[k]) { kill(this[k].s); this[k].g.disconnect(); } this[k] = null; } this.eng = null;
  }
}
