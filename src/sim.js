// Yarış simülasyonu: araçlar, yapay zekâ sürücüler, çarpışma, tur sayımı. DOM'suz.
import { Vehicle, clamp } from './physics.js';
import { surfaceAt } from './track.js';

export const DT = 1 / 240;
const wrapPi = (a) => Math.atan2(Math.sin(a), Math.cos(a));

export class Driver {
  constructor(track, spec, skill = 1, grip = 1) {
    this.track = track; this.skill = skill;
    this.profile = track.speedProfile(spec, skill * skill * grip);
    this.off = 0; this.offT = 0; this.stuck = 0; this.wander = Math.random() * 100;
  }
  update(e, world, dt) {
    const t = this.track, v = e.veh, c = e.ctrl, n = t.n, i = e.q.i, sp = Math.max(v.vf, 0);
    // Öndeki aracı geçmek için yanal kaçış
    let want = 0, hold = 1e9;
    for (const o of world.cars) {
      if (o === e || o.ghost || o.out) continue;
      let gap = o.q.s - e.q.s; if (gap > t.length / 2) gap -= t.length; if (gap < -t.length / 2) gap += t.length;
      const side = o.q.lat - e.q.lat, closing = sp - o.veh.vf;
      if (gap > -3.5 && gap < 9 + Math.max(closing, 0) * 1.6) {
        if (Math.abs(side) < 2.7) {
          const room = o.q.lat > 0 ? -1 : 1;
          want = o.q.lat + room * 2.9 - t.line.o[i];
          if (gap > 3 && gap < 7 && Math.abs(side) < 1.7) hold = Math.min(hold, o.veh.vf + (gap - 5));
        } else if (gap < 6 && Math.abs(side) < 4) want = o.q.lat - Math.sign(side) * 3.1 - t.line.o[i];
      }
    }
    this.offT += clamp(want - this.offT, -3.2 * dt, 3.2 * dt);
    const lim = t.half - 1.3, ld = 5 + sp * 0.36;
    const j = (i + Math.round(ld / t.ds)) % n, lat = clamp(t.line.o[j] + this.offT, -lim, lim);
    const tx = t.X[j] + t.TZ[j] * lat, tz = t.Z[j] - t.TX[j] * lat;
    const a = wrapPi(Math.atan2(tx - v.x, tz - v.z) - v.h), dist = Math.hypot(tx - v.x, tz - v.z);
    const lock = v.steerLimit();
    c.angle = clamp(Math.atan2(2 * v.spec.L * Math.sin(a), dist) * 1.12 + clamp(Math.atan2(v.vl, Math.max(sp, 5)), -0.3, 0.3) * 0.35
      + clamp(t.line.o[i] + this.offT - e.q.lat, -2, 2) * 0.35 / (sp + 8), -lock, lock);
    // Hız kontrolü
    const p = this.profile, k = (i + Math.round((2 + sp * 0.12) / t.ds)) % n;
    let tv = Math.min(p[k] * (1 - 0.085 * e.wear), hold);
    if (Math.abs(this.offT) > 1) tv *= 0.97;
    // Çizgiden sapma veya ön lastik doygunluğunda hız kes
    const miss = Math.abs(e.q.lat - (t.line.o[i] + this.offT));
    const lift = tv * (1 - clamp((miss - 0.7) * 0.09, 0, 0.3));
    if (e.offTrack >= 2) tv = Math.min(tv, 24);
    const err = tv - sp, front = Math.max(v.slip[0], v.slip[1]);
    c.throttle = err > 0 && lift > sp ? clamp(0.25 + err * 0.6, 0, 1) * clamp(2.1 - front, 0.15, 1) : 0;
    c.brake = err < -0.4 ? clamp(-err * 0.45, 0, clamp(1.9 - front * 0.6, 0.35, 1)) : 0;
    if (world.started && v.speed < 1.5) { this.stuck += dt; if (this.stuck > 3) { world.respawn(e); this.stuck = 0; } } else this.stuck = 0;
  }
}

export class World {
  /** grip: ıslak zemin çarpanı; wear: lastik aşınma hızı (0 kapalı) */
  constructor(track, laps = 3, { grip = 1, wear = 0 } = {}) { this.track = track; this.laps = laps; this.grip = grip; this.wearRate = wear; this.cars = []; this.time = 0; this.started = false; this.hits = []; }
  add(spec, { s = 0, lat = 0, v = 0, skill = 0, name = '', car = null, player = false, color, solid = true } = {}) {
    const veh = new Vehicle(spec), p = this.track.at(s, lat);
    veh.reset(p.x, p.z, p.h, v);
    const e = { veh, ctrl: { throttle: 0, brake: 0, steer: 0, hand: false }, q: { i: -1 }, name, car, player, color, solid, lap: 0, lapStart: 0, laps: [], best: Infinity, finished: false, finishTime: 0, offTrack: 0, lapDirty: false, driver: skill ? new Driver(this.track, spec, skill, this.grip) : null, wear: 0, tyre: [0, 0, 0, 0], out: false };
    this.track.locate(veh.x, veh.z, e.q);
    e.prog = e.q.s > this.track.length * 0.6 ? e.q.s - this.track.length : e.q.s;
    e.maxLap = Math.floor(e.prog / this.track.length); veh.y = e.q.y;
    this.cars.push(e); return e;
  }
  respawn(e) {
    const p = this.track.at(e.q.s, clamp(e.q.lat, -this.track.half + 2, this.track.half - 2));
    e.veh.reset(p.x, p.z, p.h, 0); e.veh.y = p.y;
  }
  step(dt = DT) {
    const t = this.track;
    if (this.started) this.time += dt;
    for (const e of this.cars) {
      if (e.out) continue;
      const v = e.veh, c = e.ctrl;
      if (e.driver) e.driver.update(e, this, dt);
      if (!this.started) { c.brake = 1; c.hand = true; c.throttle = 0; v.revving = e.rev || 0; } else if (e.driver) c.hand = false;
      // Tekerlek yüzeyleri
      const rel = v.h - Math.atan2(t.TX[e.q.i], t.TZ[e.q.i]), cs = Math.cos(rel), sn = Math.sin(rel), s = v.spec;
      let off = 0;
      for (let i = 0; i < 4; i++) {
        const px = i < 2 ? s.L * (1 - s.fw) : -s.L * s.fw, py = (i % 2 ? -0.5 : 0.5) * s.tw;
        surfaceAt(t, e.q.i, e.q.lat + px * sn + py * cs, v.surf[i]);
        v.surf[i].mu *= (this.grip < 1 && v.surf[i].type ? this.grip * 0.94 : this.grip) * (1 - 0.17 * e.tyre[i]);
        if (Math.abs(e.q.lat + px * sn + py * cs) > t.half + 1.1) off++;
      }
      if (this.wearRate && this.started && !e.finished) { let m = 0; for (let i = 0; i < 4; i++) { e.tyre[i] = Math.min(1, e.tyre[i] + this.wearRate * dt * (0.25 + Math.min(v.slip[i], 3) ** 1.5) * v.load[i] * Math.min(1, v.speed / 15)); m += e.tyre[i] / 4; } e.wear = m; }
      e.offTrack = off; if (off >= 4) e.lapDirty = true;
      v.slopeF = t.S[e.q.i] * cs; v.slopeL = -t.S[e.q.i] * sn;
      v.step(dt, c);
      if (!this.started) { v.rpm = Math.max(v.spec.idle, v.rpm + ((v.spec.idle + (v.revving || 0) * (v.spec.redline - v.spec.idle) * 0.85) - v.rpm) * dt * 6); }
      const ps = e.q.s; t.locate(v.x, v.z, e.q); v.y = e.q.y;
      this.walls(e);
      let d = e.q.s - ps; if (d > t.length / 2) d -= t.length; if (d < -t.length / 2) d += t.length;
      e.prog += d;
      const L = Math.floor(e.prog / t.length);
      if (L > e.maxLap) {
        e.maxLap = L;
        const cross = this.time - (d > 1e-6 ? ((e.prog - L * t.length) / d) * dt : 0);
        if (L > 0 && !e.finished) {
          const lt = cross - e.lapStart; e.laps.push({ t: lt, dirty: e.lapDirty }); if (lt < e.best) e.best = lt;
          if (L >= this.laps) { e.finished = true; e.finishTime = cross; }
        }
        e.lapStart = cross; e.lap = L; e.lapDirty = false;
      }
    }
    this.collide();
  }
  walls(e) {
    const t = this.track, v = e.veh, i = e.q.i, s = v.spec;
    const rel = v.h - Math.atan2(t.TX[i], t.TZ[i]);
    const ext = Math.abs(Math.sin(rel)) * s.len * 0.5 + Math.abs(Math.cos(rel)) * s.wid * 0.5;
    for (const side of [1, -1]) {
      const pen = side * e.q.lat + ext - (side > 0 ? t.WL[i] : t.WR[i]);
      if (pen <= 0) continue;
      const nx = t.TZ[i] * side, nz = -t.TX[i] * side; // duvara doğru
      v.x -= nx * pen; v.z -= nz * pen; e.q.lat -= side * pen;
      const vn = v.vx * nx + v.vz * nz;
      if (vn > 0) {
        const tx = t.TX[i], tz = t.TZ[i], vt = v.vx * tx + v.vz * tz, j = vn * 1.25;
        v.vx -= nx * j; v.vz -= nz * j;
        const f = Math.min(Math.abs(vt), 0.28 * j) * Math.sign(vt); v.vx -= tx * f; v.vz -= tz * f;
        // Burnu duvar boyunca hizalayan tork
        const align = Math.cos(rel) >= 0 ? -Math.sin(rel) : Math.sin(rel);
        v.r += clamp(align * vn * 0.35, -1.6, 1.6); v.r *= 0.8;
        if (vn > 0.8) this.hits.push({ e, x: v.x + nx * s.wid / 2, z: v.z + nz * s.wid / 2, y: v.y, v: vn });
      }
    }
  }
  collide() {
    const cs = this.cars;
    for (let a = 0; a < cs.length; a++) for (let b = a + 1; b < cs.length; b++) {
      const A = cs[a].veh, B = cs[b].veh; if (!cs[a].solid || !cs[b].solid || cs[a].out || cs[b].out) continue;
      if ((A.x - B.x) ** 2 + (A.z - B.z) ** 2 > 36) continue;
      for (const pa of [-1, 0, 1]) for (const pb of [-1, 0, 1]) {
        const ra = A.spec.wid * 0.5, rb = B.spec.wid * 0.5, la = (A.spec.len * 0.5 - ra) * pa, lb = (B.spec.len * 0.5 - rb) * pb;
        const ax = Math.sin(A.h) * la, az = Math.cos(A.h) * la, bx = Math.sin(B.h) * lb, bz = Math.cos(B.h) * lb;
        const dx = B.x + bx - A.x - ax, dz = B.z + bz - A.z - az, d = Math.hypot(dx, dz) || 0.01, pen = ra + rb - d;
        if (pen <= 0) continue;
        const nx = dx / d, nz = dz / d, ma = 1 / A.spec.mass, mb = 1 / B.spec.mass, tot = ma + mb;
        A.x -= nx * pen * ma / tot; A.z -= nz * pen * ma / tot; B.x += nx * pen * mb / tot; B.z += nz * pen * mb / tot;
        // Temas noktası hızları (h artışı: ileri -> sol)
        const vax = A.vx + A.r * az, vaz = A.vz - A.r * ax, vbx = B.vx + B.r * bz, vbz = B.vz - B.r * bx;
        const vn = (vax - vbx) * nx + (vaz - vbz) * nz; if (vn <= 0) continue;
        const ca = az * nx - ax * nz, cb = bz * nx - bx * nz;
        const J = 1.2 * vn / (tot + ca * ca / A.spec.Iz + cb * cb / B.spec.Iz);
        A.vx -= nx * J * ma; A.vz -= nz * J * ma; A.r -= ca * J / A.spec.Iz * 0.6;
        B.vx += nx * J * mb; B.vz += nz * J * mb; B.r += cb * J / B.spec.Iz * 0.6;
        if (vn > 0.8) this.hits.push({ e: cs[a], e2: cs[b], x: A.x + ax + nx * ra, z: A.z + az + nz * ra, y: A.y, v: vn });
      }
    }
  }
  order() {
    return [...this.cars].sort((a, b) => (a.out || b.out ? (a.out && b.out ? b.outAt - a.outAt : a.out ? 1 : -1) : a.finished && b.finished ? a.finishTime - b.finishTime : a.finished ? -1 : b.finished ? 1 : b.prog - a.prog));
  }
}

/** Yapay zekâ ile bir bölümü koşup referans süreyi bulur (lisans hedefleri). */
export function referenceTime(track, spec, from, to, v0 = 0, skill = 1) {
  const w = new World(track, 99), e = w.add(spec, { s: from, v: v0, skill, lat: 0 });
  w.started = true; const goal = e.prog + (to - from);
  while (e.prog < goal && w.time < 300) w.step();
  return e.prog >= goal ? w.time : NaN;
}
