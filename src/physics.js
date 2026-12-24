// Araç fiziği: 4 tekerlekli düzlemsel model, birleşik kaymalı lastik eğrisi,
// yük transferi, aerodinamik, motor/şanzıman/diferansiyel. DOM'dan bağımsızdır.
//
// Eksenler: gövdede x = ileri, y = sol. Dünyada ileri = (sin h, cos h) (x,z).
// Tekerlekler: 0 ön-sol, 1 ön-sağ, 2 arka-sol, 3 arka-sağ.

export const G = 9.81;
const TC = 1.45;
const TB = Math.tan(Math.PI / (2 * TC));
const KP = 0.10;   // tepe tutunmanın boyuna kayma oranı
const AP = 0.135;  // tepe tutunmanın yanal kayma tanjantı
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;

/** Normalize lastik eğrisi: rho=1'de 1.0, sonrasında kayma ile düşer. */
export const tyreCurve = (rho) => Math.sin(TC * Math.atan(TB * rho));

const SHAPES = {
  na: [[0, .55], [.2, .72], [.4, .88], [.6, 1], [.8, .97], [.92, .88], [1, .78]],
  turbo: [[0, .4], [.2, .6], [.35, .95], [.5, 1], [.7, .97], [.85, .84], [1, .66]],
  v8: [[0, .65], [.2, .85], [.4, .97], [.55, 1], [.75, .95], [.9, .84], [1, .72]],
  race: [[0, .4], [.2, .6], [.4, .8], [.6, .94], [.8, 1], [.95, .94], [1, .88]],
};
function shapeAt(shape, x) {
  const s = SHAPES[shape];
  x = clamp(x, 0, 1);
  for (let i = 1; i < s.length; i++) {
    if (x <= s[i][0]) return lerp(s[i - 1][1], s[i][1], (x - s[i - 1][0]) / (s[i][0] - s[i - 1][0]));
  }
  return s[s.length - 1][1];
}

/** Yükseltmeleri ve ayarları uygulayıp fizik parametrelerini üretir. */
export function buildSpec(car, up = {}, setup = {}, cond = null) {
  const eng = up.engine || 0, tyre = up.tyre || 0, wt = up.weight || 0, sus = up.susp || 0;
  const hp = car.hp * (1 + eng * 0.11) * (cond ? 1 - 0.1 * (cond.eng || 0) - 0.04 * (cond.oil || 0) : 1);
  const mass = car.mass * (1 - wt * 0.05) + 75;
  let peak = 0;
  for (let x = 0.3; x <= 1; x += 0.01) peak = Math.max(peak, shapeAt(car.shape, x) * x * car.redline);
  const maxTorque = (hp * 735.5) / (peak * Math.PI / 30);
  const n = car.gears, v1 = car.v1 / 3.6;
  const vt = (car.vtop / 3.6) * (1 + eng * 0.03) * (1 - (setup.final || 0) * 0.04);
  const wr = car.redline * Math.PI / 30;
  const ratios = [];
  for (let i = 0; i < n; i++) ratios.push((wr * car.R) / (v1 * Math.pow(vt / v1, Math.pow(i / (n - 1), 0.88))));
  return {
    name: car.name, shape: car.shape, drive: car.drive, hp, mass, L: car.L, fw: car.fw,
    hcg: car.hcg - sus * 0.015, tw: car.tw, R: car.R, len: car.len, wid: car.wid,
    idle: 900, redline: car.redline, maxTorque, ratios,
    drag: car.drag, clF: car.clF, clR: car.clR,
    mu: car.mu * (1 + tyre * 0.075) * (1 + sus * 0.012) * (1 - 0.04 * (cond?.body || 0)),
    brakeT: mass * G * car.R * 1.45, bias: clamp(0.64 + (setup.bias || 0) * 0.02, 0.4, 0.85),
    roll: clamp(car.roll + (setup.roll || 0) * 0.03, 0.3, 0.75), lsd: clamp(0.35 + (setup.lsd || 0) * 0.08, 0, 0.9),
    shiftTime: car.shiftTime, Iz: mass * Math.pow(0.3 * car.len, 2), Iw: 1.3, Ie: 0.13,
  };
}
export const engineTorque = (s, rpm) => s.maxTorque * shapeAt(s.shape, rpm / s.redline);

/** Performans puanı: güç/ağırlık + tutunma + aero. */
export const perfPoints = (s) => Math.round(150 + 1050 * Math.pow(s.hp / s.mass, 0.75) * 0.62 + (s.mu - 0.9) * 420 + (s.clF + s.clR) * 28);

export class Vehicle {
  constructor(spec) {
    this.spec = spec;
    this.assist = { tcs: true, abs: true, asm: true, auto: true, steer: true };
    this.surf = [0, 1, 2, 3].map(() => ({ mu: 1, drag: 0, type: 0 }));
    this.reset(0, 0, 0);
  }
  reset(x, z, h, v = 0) {
    Object.assign(this, {
      x, z, h, y: 0, vx: Math.sin(h) * v, vz: Math.cos(h) * v, r: 0,
      w: [0, 0, 0, 0].map(() => v / this.spec.R), wa: [0, 0, 0, 0],
      kappa: [0, 0, 0, 0], alpha: [0, 0, 0, 0], slip: [0, 0, 0, 0], load: [1, 1, 1, 1],
      gear: 1, rpm: 900, shiftT: 0, shiftCd: 0, ax: 0, ay: 0, roll: 0, pitch: 0, rollV: 0, pitchV: 0,
      delta: 0, speed: v, vf: v, vl: 0, tcs: 1, slopeF: 0, slopeL: 0, throttle: 0, brake: 0, limiter: false, revT: 0,
    });
    if (v > 0) this.gear = this.bestGear(v);
  }
  bestGear(v) {
    const s = this.spec;
    for (let g = 1; g <= s.ratios.length; g++)
      if ((v / s.R) * s.ratios[g - 1] * 30 / Math.PI < s.redline * 0.9) return g;
    return s.ratios.length;
  }
  shift(d) {
    const g = clamp(this.gear + d, -1, this.spec.ratios.length);
    if (g === this.gear || this.shiftT > 0) return;
    // Aşırı devre düşürecek vites küçültmeyi engelle
    if (d < 0 && g > 0 && (this.vf / this.spec.R) * this.spec.ratios[g - 1] * 30 / Math.PI > this.spec.redline * 1.06) return;
    if (g < 1 && this.vf > 3) return;
    this.gear = g; this.shiftT = this.spec.shiftTime; this.shiftCd = 0.55;
  }
  /** Bu hızda kullanılabilir en fazla direksiyon açısı (rad). */
  steerLimit() {
    const s = this.spec, v = Math.max(this.speed, 1);
    return Math.min(0.6, (s.L * s.mu * G * 1.05) / (v * v) + 0.115);
  }

  /** c: {throttle, brake, hand, steer(-1..1, sol +), angle?} */
  step(dt, c) {
    const s = this.spec, A = this.assist;
    const sh = Math.sin(this.h), ch = Math.cos(this.h);
    let vf = this.vx * sh + this.vz * ch, vl = this.vx * ch - this.vz * sh;
    this.speed = Math.hypot(vf, vl);

    // --- Pedallar ve geri vites ---
    let thr = clamp(c.throttle, 0, 1), brk = clamp(c.brake, 0, 1);
    if (A.auto) {
      if (this.gear > 0 && brk > 0.3 && thr < 0.1 && this.speed < 0.6) {
        this.revT += dt; if (this.revT > 0.25 && c.allowReverse) this.gear = -1;
      } else if (this.gear < 0 && thr > 0.1 && vf > -1) this.gear = 1;
      else if (this.gear > 0) this.revT = 0;
      if (this.gear === 0) this.gear = 1;
      if (this.gear < 0) { const t = thr; thr = brk; brk = t; }
    }
    this.throttle = thr; this.brake = brk;

    // --- Direksiyon ---
    let target;
    if (c.angle !== undefined) target = clamp(c.angle, -0.6, 0.6);
    else {
      target = c.steer * (A.steer ? this.steerLimit() : 0.5);
      if (A.steer && vf > 6) {
        const beta = Math.atan2(vl - this.r * s.L * s.fw, vf);
        if (Math.abs(beta) > 0.05) target += (beta - Math.sign(beta) * 0.05) * 0.8;
      }
    }
    this.delta += clamp(clamp(target, -0.6, 0.6) - this.delta, -4 * dt, 4 * dt);

    // --- Tekerlek yükleri ---
    const v2 = vf * vf, df = s.clF * v2, dr = s.clR * v2, W = s.mass * G;
    const lt = (s.mass * this.ax * s.hcg) / s.L;
    const Ff = Math.max(W * s.fw - lt + df, 0), Fr = Math.max(W * (1 - s.fw) + lt + dr, 0);
    const yt = (s.mass * this.ay * s.hcg) / s.tw;
    const Fz = [Ff / 2 - yt * s.roll, Ff / 2 + yt * s.roll, Fr / 2 - yt * (1 - s.roll), Fr / 2 + yt * (1 - s.roll)];
    for (let a = 0; a < 4; a += 2) {
      if (Fz[a] < 0) { Fz[a + 1] += Fz[a]; Fz[a] = 0; }
      if (Fz[a + 1] < 0) { Fz[a] += Fz[a + 1]; Fz[a + 1] = 0; }
    }

    // --- Motor ve şanzıman ---
    const dF = s.drive === 'FF' ? 1 : s.drive === 'AWD' ? 0.42 : 0;
    const wF = (this.w[0] + this.w[1]) / 2, wR = (this.w[2] + this.w[3]) / 2;
    const wd = dF * wF + (1 - dF) * wR;
    this.shiftT = Math.max(0, this.shiftT - dt); this.shiftCd = Math.max(0, this.shiftCd - dt);
    const ratio = this.gear > 0 ? s.ratios[this.gear - 1] : this.gear < 0 ? -s.ratios[0] : 0;
    const wheelRpm = Math.abs(wd * ratio) * 30 / Math.PI;
    if (A.auto && this.gear > 0 && this.shiftT <= 0 && this.shiftCd <= 0) {
      const groundRpm = (Math.max(vf, 0) / s.R) * ratio * 30 / Math.PI;
      if (wheelRpm > s.redline * 0.965 && groundRpm > s.redline * 0.7 && this.gear < s.ratios.length) this.shift(1);
      else if (this.gear > 1 && (groundRpm / ratio) * s.ratios[this.gear - 2] < s.redline * (brk > 0.2 ? 0.86 : 0.78)) this.shift(-1);
    }
    let clutch = this.shiftT > 0 || this.gear === 0 ? 0 : 1;
    // Kalkışta debriyaj kaydırma
    const launch = s.redline * (0.25 + 0.3 * thr);
    let rpmT = clutch ? Math.max(wheelRpm, thr > 0.02 ? launch : s.idle, s.idle)
      : this.gear === 0 ? lerp(s.idle, s.redline, thr) : Math.max(s.idle, wheelRpm);
    this.rpm += clamp(rpmT - this.rpm, -22000 * dt, 18000 * dt);
    this.limiter = this.rpm > s.redline * 1.005;
    if (A.tcs) {
      let k = 0;
      if (dF > 0) k = Math.max(k, this.kappa[0], this.kappa[1]);
      if (dF < 1) k = Math.max(k, this.kappa[2], this.kappa[3]);
      const t = this.gear < 0 ? 1 : clamp(1 - (k - 0.085) * 9, 0.08, 1);
      this.tcs += (t - this.tcs) * Math.min(1, dt * 40);
    } else this.tcs = 1;
    const thrE = thr * this.tcs;
    let Te = this.limiter ? -0.1 * s.maxTorque
      : engineTorque(s, this.rpm) * thrE - (1 - thrE) * s.maxTorque * 0.13 * (this.rpm / s.redline) * (wheelRpm > s.idle ? 1 : 0);
    const Td = Te * ratio * clutch * 0.9;
    const Ieng = clutch ? s.Ie * ratio * ratio : 0;

    // --- Lastik kuvvetleri ---
    let Fx = 0, Fy = 0, Mz = 0;
    const lf = s.L * (1 - s.fw), lr = s.L * s.fw, cd = Math.cos(this.delta), sd = Math.sin(this.delta);
    for (let i = 0; i < 4; i++) {
      const front = i < 2, px = front ? lf : -lr, py = (i % 2 ? -0.5 : 0.5) * s.tw;
      const ux = vf - this.r * py, uy = vl + this.r * px;
      const vlong = front ? ux * cd + uy * sd : ux, vlat = front ? -ux * sd + uy * cd : uy;
      const den = Math.max(Math.abs(vlong), 3);
      const ty = -vlat / den, kx = (this.w[i] * s.R - vlong) / den;
      const rho = Math.max(Math.hypot(kx / KP, ty / AP), 1e-4);
      const nom = (W / 4);
      const mu = s.mu * this.surf[i].mu * clamp(1.06 - 0.1 * (Fz[i] / nom), 0.7, 1.06);
      const F = mu * Fz[i] * tyreCurve(rho);
      const K = F / rho / KP / den; // N / (m/s) boyuna sertlik (sekant)
      // Tekerlek dönüşünü örtük çöz: düşük hızda da kararlı
      const axle = front ? dF : 1 - dF;
      let T = (Td * axle) / 2;
      if (axle > 0) {
        const o = front ? 1 - i : 5 - i;
        const cap = 40 + s.lsd * Math.abs(Td * axle) * 0.5;
        T += clamp((this.w[o] - this.w[i]) * 50, -cap, cap);
      }
      const I = s.Iw + (axle > 0 ? (Ieng * axle) / 2 : 0);
      const Ieff = I + dt * s.R * s.R * K;
      let w = (I * this.w[i] + dt * T + dt * s.R * K * vlong) / Ieff;
      let bt = brk * s.brakeT * (front ? s.bias : 1 - s.bias) / 2 * (s.mu / 1.0);
      if (A.abs && this.speed > 2) bt *= this.kappa[i] < 0 ? clamp(1 - (Math.hypot(this.kappa[i] / KP, this.alpha[i] / AP) - 0.85) * 1.6, 0.04, 1) : 1;
      if (!front && c.hand) bt += s.brakeT * 0.45;
      bt += 6 + this.surf[i].drag * Fz[i] * s.R;
      const dw = (dt * bt) / Ieff;
      w = Math.abs(w) <= dw ? 0 : w - Math.sign(w) * dw;
      this.w[i] = w; this.wa[i] += w * dt;
      const lim = mu * Fz[i];
      const fx = clamp(K * (w * s.R - vlong), -lim, lim), fy = (F * ty) / AP / rho;
      this.kappa[i] = (w * s.R - vlong) / den; this.alpha[i] = ty;
      this.slip[i] = this.speed > 1.5 || Math.abs(w * s.R) > 3 ? rho : 0; this.load[i] = Fz[i] / nom;
      const bx = front ? fx * cd - fy * sd : fx, by = front ? fx * sd + fy * cd : fy;
      Fx += bx; Fy += by; Mz += px * by - py * bx;
    }
    // ASM: savrulmaya karşı düzeltici moment
    if (A.asm && vf > 8) {
      const beta = Math.atan2(vl - this.r * lr, vf);
      if (Math.abs(beta) > 0.09) Mz += clamp((beta - Math.sign(beta) * 0.09) * 9, -1, 1) * s.mass * 3.2;
    }
    const tfx = Fx, tfy = Fy;
    Fx -= s.drag * vf * Math.abs(vf) + W * this.slopeF;
    Fy -= s.drag * 2 * vl * Math.abs(vl) + W * this.slopeL;

    // --- Entegrasyon ---
    const axw = (Fx * sh + Fy * ch) / s.mass, azw = (Fx * ch - Fy * sh) / s.mass;
    this.vx += axw * dt; this.vz += azw * dt;
    this.r += (Mz / s.Iz) * dt;
    this.x += this.vx * dt; this.z += this.vz * dt; this.h += this.r * dt;
    const f = Math.min(1, dt / 0.07);
    this.ax += (tfx / s.mass - this.ax) * f; this.ay += (tfy / s.mass - this.ay) * f;
    // Görsel süspansiyon (yaylı-amortisörlü yalpa/dalış)
    const kS = 130, cS = 14;
    this.rollV += ((this.ay * 0.0065 - this.roll) * kS - this.rollV * cS) * dt; this.roll += this.rollV * dt;
    this.pitchV += ((-this.ax * 0.0042 - this.pitch) * kS - this.pitchV * cS) * dt; this.pitch += this.pitchV * dt;
    this.vf = this.vx * Math.sin(this.h) + this.vz * Math.cos(this.h);
    this.vl = this.vx * Math.cos(this.h) - this.vz * Math.sin(this.h);
  }
}
