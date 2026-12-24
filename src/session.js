// Tek bir sürüş oturumu: yarış, zamana karşı, lisans testi ve tekrar izleme.
import * as THREE from 'three';
import { clamp, lerp } from './physics.js';
import { World, Driver, DT } from './sim.js';
import { buildEnvironment } from './environment.js';
import { buildCar, poseCar } from './carmodel.js';
import { Skids, Particles, DriveLine } from './fx.js';
import { Hud, fmt } from './hud.js';
import { LiveEnv } from './post.js';

const F = 13, REC = 1 / 30; // tekrar karesi: x,y,z,h,pitch,roll,delta,slopeF,rpm,thr,speed,slip,brake
export const CAMS = ['Takip', 'Yakın takip', 'Kaput', 'Tampon'];

export const DRAG = 402.3, ELIM = 26;
const DRIFT = 60;

export class Session {
  /** kind (yarış türü): std | elim | chase | drag | endur; cond: day | dusk | rain | night
   *  o: {renderer, post, audio, input, settings, track, mode:'race'|'trial'|'license'|'drift', laps, grid:[{car,spec,color,name,skill,player}], lic, ghost, onEnd, onLap} */
  constructor(o) {
    this.kind = 'std'; Object.assign(this, o); const { track, renderer, settings, kind } = this, race = this.mode === 'race';
    this.env = buildEnvironment(track, renderer, settings.quality, this.cond || (track.def.theme === 'city' ? 'night' : 'day')); this.scene = this.env.scene; renderer.toneMappingExposure = this.env.theme.exp;
    this.cam = new THREE.PerspectiveCamera(58, 1, .12, 6000);
    this.world = new World(track, race && kind !== 'elim' && kind !== 'drag' ? this.laps : 9999, { grip: this.env.theme.grip || 1, wear: kind === 'endur' ? .0034 : 0 });
    this.rolling = !race || kind === 'chase';
    const lic = this.lic;
    this.grid.forEach((g, i) => {
      const n = this.grid.length, chase = kind === 'chase', me = g.player, drag = kind === 'drag', trial = this.mode === 'trial', dr = this.mode === 'drift';
      const s = lic ? lic.from : trial ? -170 : dr ? -DRIFT : drag ? -140 : chase ? (me ? -40 : (this.lead ?? 60) + (n - 2 - i) * (this.gap ?? 45)) : -9 - i * 9;
      const lat = drag ? (i ? 2.7 : -2.7) : race && !chase ? (i % 2 ? 2.7 : -2.7) : track.line.o[track.at(s).i];
      const e = this.world.add(g.spec, { ...g, s, lat, v: lic ? lic.v0 : trial ? 28 : dr ? 16 : chase ? 24 : 0 });
      e.model = buildCar(g.car, g.color, { look: g.look }); this.scene.add(e.model.root); if (g.player) this.me = e;
    });
    const drift = this.mode === 'drift'; this.dr = { total: 0, chain: 0, t: 0, idle: 0, best: 0, a: 0 }; this.meI = this.world.cars.indexOf(this.me); this.dragS = this.me.prog; Object.assign(this.me.veh.assist, { tcs: settings.tcs && !drift, abs: settings.abs, asm: settings.asm && !drift, auto: settings.auto, steer: settings.steer });
    this.skids = new Skids(this.scene); this.parts = new Particles(this.scene, this.env.night ? .3 : 1);
    this.profile = track.speedProfile(this.me.veh.spec, 1.02); if (settings.line) this.line = new DriveLine(this.scene, track, this.profile);
    if (this.env.night) {
      const l = this.head = new THREE.SpotLight(0xfff0d6, 62, 130, .62, 1, 1); l.castShadow = false; this.scene.add(l, l.target);
    }
    if (this.mode === 'trial') { this.rec = []; this.gq = { i: -1 }; this.setGhost(this.ghost); }
    this.hud = new Hud(this); this.phase = 'intro'; this.t = 0; this.acc = 0; this.camYaw = this.me.veh.h; this.camMode = settings.cam || 0; this.frames = []; this.recT = 0; this.shake = 0; this.poses = []; this.fov = 58; this.paused = false;
    if (settings.quality > 2 && this.post) this.live = new LiveEnv(renderer, 128);
    this.introDur = race && kind !== 'drag' ? 6.5 : 2.6; this.countDur = this.mode === 'race' ? 4 : 3;
    { const q = track.at(0); this.audio.startRace(this.world.cars, this.meI, { x: q.x, z: q.z, city: this.env.night }); }
  }
  setGhost(g) { if (this.gm) { this.scene.remove(this.gm.root); this.gm.dispose(); this.gm = null; } this.ghost = g; if (g) { this.gm = buildCar(this.me.car, 0xffffff, { ghost: true }); this.gm.root.visible = false; this.scene.add(this.gm.root); } }
  resize(w, h) { this.w = w; this.h = h; this.cam.aspect = w / h; this.cam.updateProjectionMatrix(); }

  update(dt) {
    if (this.paused) { this.render(0); return; }
    this.t += dt; const w = this.world, me = this.me, inp = this.input;
    if (this.phase === 'replay') { this.updateReplay(dt); return; }
    if (this.phase === 'intro' && (this.t > this.introDur || (this.t > .4 && inp.hit('confirm')))) { this.phase = 'count'; this.t = 0; this.lampN = 0; this.camYaw = me.veh.h; }
    if (this.phase === 'count') {
      const k = Math.floor(this.t / (this.countDur / 5)) ; const n = Math.min(5, k + 1);
      if (n !== this.lampN) { this.lampN = n; if (this.mode === 'race') this.env.setLamps(n); this.audio.beep(520, .14); this.hud.count(this.mode === 'race' ? '' : String(Math.max(1, 3 - Math.floor(this.t)))); }
      if (this.t >= this.countDur) { this.phase = 'run'; w.started = true; this.env.setLamps(5, true); this.audio.beep(1040, .5, .25); this.hud.count('BAŞLA', 1); }
    }
    // Girdi
    if (inp.hit('cam')) { this.camMode = (this.camMode + 1) % CAMS.length; this.settings.cam = this.camMode; this.hud.toast(CAMS[this.camMode]); }
    if (!me.driver) {
      const c = inp.read(dt, me.veh.speed); Object.assign(me.ctrl, c, { allowReverse: w.started }); me.rev = c.throttle;
      if (this.phase === 'run') { if (!me.veh.assist.auto) { if (inp.hit('up')) me.veh.shift(1); if (inp.hit('down')) me.veh.shift(-1); } if (inp.hit('reset')) { w.respawn(me); me.lapDirty = true; } }
    }
    // Simülasyon. Hareketli başlangıçlarda geri sayım boyunca dünya donar.
    const frozen = !w.started && this.rolling;
    if (!frozen) { this.acc = Math.min(this.acc + dt, .12); while (this.acc >= DT) { w.step(DT); this.acc -= DT; if (this.mode === 'trial') this.record(); if (this.phase === 'run') this.rules(); } }
    for (const h of w.hits) this.onHit(h); w.hits.length = 0;
    // Pozlar
    this.poses = w.cars.map((e) => { const v = e.veh, a = this.acc, s = v.surf, mx = Math.max(...v.slip); let kerb = 0, dirt = 0; for (const q of s) { if (q.type === 1) kerb = 1; if (q.type === 2) dirt = 1; }
      const b = (kerb ? Math.sin(v.wa[0] * 5) * .012 : dirt ? (Math.sin(this.t * 61) + Math.sin(this.t * 43)) * .009 : 0) * clamp(v.speed / 15, 0, 1);
      return { x: v.x + v.vx * a, y: v.y, z: v.z + v.vz * a, h: v.h + v.r * a, pitch: v.pitch, roll: v.roll, delta: v.delta, wa: v.wa, slopeF: v.slopeF, bump: b, rpm: v.rpm, throttle: w.started ? v.throttle : e.rev || 0, speed: v.speed, slip: mx, brake: v.brake, vx: v.vx, vz: v.vz, kerb, dirt, gear: v.gear, cut: v.shiftT > 0, out: e.out }; });
    if (this.phase === 'run' || this.phase === 'done') { this.recT += dt; if (this.recT >= REC && this.frames.length < 30 * 900) { this.recT %= REC; const f = new Float32Array(F * w.cars.length); this.poses.forEach((p, i) => f.set([p.x, p.y, p.z, p.h, p.pitch, p.roll, p.delta, p.slopeF, p.rpm, p.throttle, p.speed, p.slip, p.brake], i * F)); this.frames.push(f); } }
    this.effects(dt); this.ghostPose(); this.render(dt);
    if (this.phase === 'done' && this.t > 4.5 && !this.ended) { this.ended = true; this.onEnd(this.result); }
  }

  rules() {
    const w = this.world, e = this.me, v = e.veh;
    if (this.mode === 'race' && this.kind === 'elim') {
      this.next ??= ELIM + 6; if (w.time >= this.next) {
        this.next += ELIM; const alive = w.order().filter((c) => !c.out), l = alive.at(-1);
        if (l === e) return this.finish({ pos: alive.length, time: w.time, best: e.best, laps: e.laps }, `${alive.length}. SIRADA ELENDİN`);
        l.out = true; l.outAt = w.time; l.model.root.visible = false; this.hud.toast(`${l.name} elendi`, 2.6); this.audio.beep(300, .3, .12);
        if (alive.length === 2) return this.finish({ pos: 1, time: w.time, best: e.best, laps: e.laps, won: true }, 'KAZANDIN');
      } return;
    }
    if (this.kind === 'drag') for (const c of w.cars) if (!c.finished && c.prog - this.dragS >= DRAG) { c.finished = true; c.finishTime = w.time; c.trap = c.veh.speed * 3.6; }
    if (this.mode === 'drift') return this.driftRules(e, v);
    if (this.mode === 'race' && e.finished) {
      const pos = w.order().indexOf(e) + 1; this.finish({ pos, time: e.finishTime, best: e.best, laps: e.laps, won: pos === 1, trap: e.trap }, pos === 1 ? 'KAZANDIN' : `${pos}. BİTİRDİN`); e.driver = new Driver(this.track, v.spec, .8);
    } else if (this.mode === 'trial' && e.laps.length > (this.lapN || 0)) {
      this.lapN = e.laps.length; const l = e.laps[this.lapN - 1], better = !l.dirty && (!this.ghost || l.t < this.ghost.t);
      this.hud.toast(l.dirty ? `${fmt(l.t)}  geçersiz tur` : better ? `${fmt(l.t)}  YENİ REKOR` : `${fmt(l.t)}  +${(l.t - this.ghost.t).toFixed(3)}`, 3.5);
      if (better) { const g = { t: l.t, d: this.rec.map((q) => Math.round(q * 1000) / 1000) }; this.setGhost(g); } this.onLap?.(l, better ? this.ghost : null);
      this.rec = [];
    } else if (this.mode === 'license') {
      const L = this.lic, d = e.prog - this.startProg(); this.licD = d;
      if (e.offTrack >= 4) this.finish({ fail: 'Pist dışına çıktın' }, 'BAŞARISIZ');
      else if (L.type === 'stop') { if (d > L.zone[1]) this.finish({ fail: 'Durma bölgesini geçtin' }, 'BAŞARISIZ'); else if (d > L.zone[0] && v.speed < .4) this.finish({ time: w.time }, 'TAMAM'); }
      else if (d >= L.to - L.from) this.finish({ time: w.time }, 'TAMAM');
      if (w.time > 400) this.finish({ fail: 'Süre doldu' }, 'BAŞARISIZ');
    }
  }
  /** Kayma açısı × hız puanı; art arda kaydıkça çarpan artar, duvar veya pist dışı zinciri siler */
  driftRules(e, v) {
    const D = this.dr, a = v.speed > 7 && v.vf > 0 ? Math.abs(Math.atan2(v.vl, v.vf)) : 0; D.a = a;
    const lose = () => { if (D.chain > 60) this.hud.toast('Zincir koptu', 1.2); D.chain = D.t = 0; }, bank = () => { if (D.chain > 60) this.hud.toast(`+${Math.round(D.chain)}`, 1.4); D.total += D.chain; D.best = Math.max(D.best, D.chain); D.chain = D.t = D.idle = 0; };
    if (e.offTrack >= 4 || this.driftHit) { this.driftHit = false; lose(); }
    else if (a > .16 && a < 1.7) { D.idle = 0; D.t += DT; D.mult = 1 + Math.min(4, Math.floor(D.t / 1.4)) * .5; D.chain += DT * v.speed * a * 24 * D.mult; }
    else if (D.chain && (D.idle += DT) > .85) bank();
    if (e.prog >= this.track.length) { bank(); this.finish({ score: Math.round(D.total), time: this.world.time, chain: Math.round(D.best) }, 'TAMAM'); }
  }
  startProg() { return this.sp ??= this.lic.from > this.track.length * .6 ? this.lic.from - this.track.length : this.lic.from; }
  finish(r, msg) { if (this.phase === 'done') return; this.result = r; this.phase = 'done'; this.t = 0; this.camYaw = this.me.veh.h; this.hud.count(msg, 1); if (this.mode !== 'trial' && !this.me.driver) this.me.driver = new Driver(this.track, this.me.veh.spec, .7); }
  record() { if (this.me.lap < 0 || !this.world.started || this.me.maxLap < 0) return; const t = this.world.time - this.me.lapStart, n = this.rec.length / 3; if (t >= n * .05) { const v = this.me.veh; this.rec.push(v.x, v.z, v.h); } }
  ghostPose() {
    if (!this.gm) return; const g = this.ghost.d, t = (this.world.time - this.me.lapStart) / .05, i = Math.floor(t), n = g.length / 3; if (this.me.maxLap < 0 || i < 0 || i >= n - 1) { this.gm.root.visible = false; return; }
    const f = t - i, a = i * 3, x = lerp(g[a], g[a + 3], f), z = lerp(g[a + 1], g[a + 4], f); this.track.locate(x, z, this.gq); if (this.gq.lat > 60) this.gq.i = -1;
    const near = Math.hypot(x - this.me.veh.x, z - this.me.veh.z); this.gm.root.visible = near > 3.5 || this.camMode < 2; poseCar(this.gm, { x, y: this.gq.y, z, h: lerp(g[a + 2], g[a + 5], f), delta: 0, wa: null }); this.gp = { x, z };
  }
  onHit(h) { const mine = h.e === this.me || h.e2 === this.me, d = Math.hypot(h.x - this.cam.position.x, h.z - this.cam.position.z); if (d < 80) this.audio.hit(h.v * (mine ? 1 : 6 / (d + 6))); if (h.v > 1.6) this.parts.spark(h.x, h.y, h.z, h.e.veh.vx, h.e.veh.vz, Math.min(16, 3 + h.v * 2 | 0)); if (mine) { this.shake = Math.min(.5, this.shake + h.v * .05); this.driftHit = true; this.input.rumble?.(Math.min(120, 20 + h.v * 12)); } }
  effects(dt) {
    const wet = this.env.wet; this.world.cars.forEach((e, k) => { if (e.out) return; const v = e.veh, s = v.spec, sh = Math.sin(v.h), ch = Math.cos(v.h); if (Math.hypot(v.x - this.cam.position.x, v.z - this.cam.position.z) > 160) return;
      for (let i = 0; i < 4; i++) { const f = i < 2 ? s.L * (1 - s.fw) : -s.L * s.fw, l = (i % 2 ? -.5 : .5) * s.tw, x = v.x + sh * f + ch * l, z = v.z + ch * f - sh * l, dirt = v.surf[i].type === 2, q = v.speed > 2 || Math.abs(v.w[i]) > 12 ? v.slip[i] : 0;
        const on = v.load[i] > .2; this.skids.add(k * 4 + i, x, v.y + (Math.abs(e.q.lat + l) > this.track.half ? -.0 : 0), z, v.h, dirt || !on ? 0 : clamp((q - 1.15) * .55, 0, .62) * (wet ? .35 : 1)); if (wet && i > 1 && !dirt && v.speed > 9 && Math.random() < dt * v.speed * .9) this.parts.spray(x, v.y, z, v.vx, v.vz, clamp(v.speed / 45, .3, 1));
        const p = dirt ? clamp(v.speed / 25, 0, 1) * .8 : clamp((q - 1.7) * .7, 0, 1); if (on && p > .05 && Math.random() < p * dt * 38) this.parts.smoke(x, v.y, z, v.vx, v.vz, Math.max(.35, p) * (wet && !dirt ? .5 : 1), dirt); }
      const cut = v.shiftT > 0; if (cut && !e.wasCut && s.hp > 260 && v.rpm > s.redline * .8 && e.car) { const r = s.len * .5 + .05; this.parts.flame(v.x - sh * r + ch * .3, v.y + .32, v.z - ch * r - sh * .3, v.vx, v.vz); } e.wasCut = cut;
    });
  }

  render(dt) {
    const w = this.world, P = this.poses; if (!P.length) return;
    w.cars.forEach((e, i) => { poseCar(e.model, P[i]); e.model.setLights(this.env.night, P[i].brake > .05); });
    if (dt) this.camera(dt, P[this.meI]); this.finishRender(dt, P);
    this.hud.update(this, dt);
  }
  finishRender(dt, P) {
    const c = this.cam, p = P[this.meI], f = this.focus || p; this.env.update(performance.now() / 1000, new THREE.Vector3(f.x, f.y || 0, f.z), c.position, this.camVel(dt, c));
    if (this.head) { const s = Math.sin(p.h), k = Math.cos(p.h); this.head.position.set(p.x - s * .5, p.y + 1.3, p.z - k * .5); this.head.target.position.set(p.x + s * 30, p.y + .3, p.z + k * 30); }
    if (this.line) { this.line.o.visible = this.phase !== 'replay' && this.phase !== 'done'; if (this.line.o.visible) this.line.update(this.me.q.i, this.me.veh.speed); }
    if (dt) { this.parts.update(dt, this.h * this.renderer.getPixelRatio()); const m = c.matrixWorld.elements; this.audio.update(P, this.meI, { x: c.position.x, y: c.position.y, z: c.position.z, rx: m[0], rz: m[2] }); }
    if (!this.post) { this.renderer.render(this.scene, c); return; }
    if (this.live && this.post.q > 2 && (this.liveK = !this.liveK)) { const t = this.live.step(this.scene, f.x, (f.y || 0) + .75, f.z); if (t) for (const e of this.world.cars) e.model.setEnv(t); }
    const T = this.env.theme, N = this.env.night; this.post.render(this.scene, c, { dt, exposure: T.exp, sun: N || T.rain ? null : this.env.sd, sunCol: T.sunCol, flare: T.flare ?? 1, blur: this.settings.blur === false ? 0 : .55, bloom: N ? .2 : T.rain ? .1 : .09, th: N ? .85 : 1.5, ca: clamp(p.speed / 90, 0, 1) * .012, ...T.post });
  }
  camVel(dt, c) { const L = this._lc ||= c.position.clone(), V = this._cv ||= new THREE.Vector3(); if (dt) { V.copy(c.position).sub(L).divideScalar(dt); if (V.length() > 130) V.set(0, 0, 0); L.copy(c.position); } return V; }
  camera(dt, p) {
    const c = this.cam, me = this.me, sh = Math.sin(p.h), ch = Math.cos(p.h); let fov = 58; this.focus = null; me.model.body.visible = true;
    if (this.phase === 'intro' && this.mode === 'race' && this.kind !== 'drag') {
      const u = this.t / this.introDur;
      if (u < .5) { const q = this.track.at(60 - u * 70, -this.track.half * .4), a = this.track.at(-30); c.position.set(q.x, q.y + 7 - u * 9, q.z); c.lookAt(a.x, a.y + 1, a.z); }
      else { const k = p.h + 2.6 - (u - .5) * 3.4; c.position.set(p.x + Math.sin(k) * 5.4, p.y + 1.1 + (u - .5), p.z + Math.cos(k) * 5.4); c.lookAt(p.x, p.y + .6, p.z); fov = 44; }
      this.setFov(fov); return;
    }
    if (this.phase === 'done') { const k = p.h + 2.5 + this.t * .25; c.position.set(p.x + Math.sin(k) * 6, p.y + 1.5, p.z + Math.cos(k) * 6); c.lookAt(p.x, p.y + .6, p.z); this.setFov(48); return; }
    const back = this.input.down('back'), m = this.camMode, s = me.car; this.shake *= Math.exp(-dt * 7);
    const J = (this.shake + clamp(p.speed / 90, 0, 1) * .010 + (p.dirt ? .03 : p.kerb ? .016 : 0) * clamp(p.speed / 20, 0, 1)), jx = (Math.random() - .5) * J, jy = (Math.random() - .5) * J;
    if (m < 2) {
      const vh = p.speed > 4 && me.veh.vf > 0 ? Math.atan2(p.vx, p.vz) : p.h; let tgt = p.h + clamp(Math.atan2(Math.sin(vh - p.h), Math.cos(vh - p.h)), -.5, .5) * .55, d = tgt - this.camYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.camYaw += d * Math.min(1, dt * 9);
      this.accel = lerp(this.accel || 0, clamp(me.veh.ax, -12, 8), Math.min(1, dt * 5));
      const a = this.camYaw + (back ? Math.PI : 0), D = (m ? 4.7 : 6.1) + this.accel * .045, H = m ? 1.45 : 1.95; c.position.set(p.x - Math.sin(a) * D + jx, p.y + H - Math.sin(Math.atan(p.slopeF)) * D + jy, p.z - Math.cos(a) * D); c.lookAt(p.x + Math.sin(a) * 6, p.y + .75 + p.slopeF * 6, p.z + Math.cos(a) * 6); fov = 56 + clamp(p.speed / 80, 0, 1) * 16;
    } else {
      const E = me.model.eye, f = m === 2 ? E.z : E.nose + .05, y = m === 2 ? E.y : .55, dir = back ? -1 : 1; me.model.body.visible = m === 2 && !back; const pi = p.slopeF - p.pitch * .6;
      c.position.set(p.x + sh * f + jx * .6, p.y + y + f * p.slopeF + p.bump + jy * .6, p.z + ch * f); c.up.set(ch * -Math.sin(p.roll * .5), Math.cos(p.roll * .5), sh * Math.sin(p.roll * .5)); c.lookAt(c.position.x + sh * 10 * dir, c.position.y + pi * 10 - .35, c.position.z + ch * 10 * dir); c.up.set(0, 1, 0); fov = 62 + clamp(p.speed / 80, 0, 1) * 14;
    }
    this.setFov(lerp(this.fov, fov, Math.min(1, dt * 5)));
  }
  setFov(f) { this.fov = f; this.cam.fov = this.cam.aspect < 1 ? f * 1.25 : f; this.cam.updateProjectionMatrix(); }

  startReplay() { this.phase = 'replay'; this.rt = 0; this.ended = false; this.paused = false; this.hud.setReplay(true); this.rwa = this.world.cars.map(() => 0); this.shot = null; if (this.gm) this.gm.root.visible = false; for (const e of this.world.cars) e.model.root.visible = true; }
  updateReplay(dt) {
    const sp = this.input.down('back') ? .35 : 1; this.rt += dt * sp; const k = this.rt / REC, i = Math.floor(k); if (this.input.hit('confirm') || this.input.hit('pause') || i >= this.frames.length - 2) { this.hud.setReplay(false); this.onReplayEnd(); return; }
    const A = this.frames[i], B = this.frames[i + 1], f = k - i;
    this.poses = this.world.cars.map((e, c) => { const o = c * F, g = (j) => lerp(A[o + j], B[o + j], f), jump = Math.hypot(A[o] - B[o], A[o + 2] - B[o + 2]) > 6, q = (j) => (jump ? B[o + j] : g(j)), h = q(3), v = g(10); this.rwa[c] += v / e.car.R * dt * sp; const a = this.rwa[c];
      return { x: q(0), y: q(1), z: q(2), h, pitch: g(4), roll: g(5), delta: g(6), slopeF: g(7), rpm: g(8), throttle: g(9), speed: v, slip: g(11), brake: g(12), wa: [a, a, a, a], bump: 0, vx: Math.sin(h) * v, vz: Math.cos(h) * v }; });
    const p = this.poses[this.meI], c = this.cam; this.shotT = (this.shotT || 0) + dt; this.focus = p; this.me.model.body.visible = true;
    const d = this.shot ? Math.hypot(this.shot.x - p.x, this.shot.z - p.z) : 0;
    if (!this.shot || this.shotT > 9 || (this.shot.k === 'tv' && d > 95 && this.shotT > 2)) {
      this.shotT = 0; this.sn = (this.sn || 0) + 1; const q = this.track.locate(p.x, p.z, { i: -1 }), kind = this.sn % 4 === 3 ? 'orbit' : this.sn % 6 === 5 ? 'low' : 'tv';
      this.post?.cut(); if (kind === 'tv') { const s = q.s + clamp(p.speed * 1.7, 25, 85), i2 = this.track.at(s).i, side = -Math.sign(this.track.K[i2] || 1) * (this.sn % 2 ? 1 : -1), W = side > 0 ? this.track.WL[i2] : this.track.WR[i2], z = this.track.at(s, side * (W - .8)); this.shot = { k: kind, x: z.x, z: z.z, y: z.y + [1.3, 3.6, 5.5][this.sn % 3] }; } else this.shot = { k: kind, x: p.x, z: p.z, a: Math.random() * 6 };
    }
    const S = this.shot, sh = Math.sin(p.h), ch = Math.cos(p.h);
    if (S.k === 'tv') { c.position.set(S.x, S.y, S.z); c.lookAt(p.x + p.vx * .06, p.y + .6, p.z + p.vz * .06); this.setFov(clamp(2 * Math.atan(5.2 / Math.max(d, 4)) * 57.3, 9, 62)); }
    else if (S.k === 'orbit') { const a = p.h + S.a + this.shotT * .35; c.position.set(p.x + Math.sin(a) * 5.6, p.y + 1.2, p.z + Math.cos(a) * 5.6); c.lookAt(p.x, p.y + .6, p.z); this.setFov(50); }
    else { c.position.set(p.x + ch * 1.55 - sh * 2.6, p.y + .5, p.z - sh * 1.55 - ch * 2.6); c.lookAt(p.x + ch * .9 + sh * 6, p.y + .55, p.z - sh * .9 + ch * 6); this.setFov(64); }
    this.world.cars.forEach((e, j) => { poseCar(e.model, this.poses[j]); e.model.setLights(this.env.night, this.poses[j].brake > .05); if (this.poses[j].slip > 1.7 && Math.random() < dt * 25) { const q = this.poses[j]; this.parts.smoke(q.x - Math.sin(q.h) * 1.3, q.y, q.z - Math.cos(q.h) * 1.3, q.vx, q.vz, .6); } });
    this.finishRender(dt, this.poses);
  }
  dispose() { this.live?.dispose(); this.audio.stop(); this.hud.dispose(); this.world.cars.forEach((e) => e.model.paint.dispose()); this.env.dispose(); }
}
