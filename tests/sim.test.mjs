import test from 'node:test';
import assert from 'node:assert/strict';
import { Vehicle, buildSpec, tyreCurve, G } from '../src/physics.js';
import { CARS, carById } from '../src/cars.js';
import { TRACKS, Track } from '../src/track.js';
import { World, DT, referenceTime } from '../src/sim.js';

const tracks = TRACKS.map((d) => new Track(d));
const drive = (v, c, T, stop = () => false) => { let t = 0; while (t < T && !stop(v)) { v.step(DT, c); t += DT; } return t; };
const ctl = (o) => ({ throttle: 0, brake: 0, steer: 0, hand: false, ...o });

test('lastik eğrisi rho=1 civarında tepe yapar ve sonra düşer', () => {
  assert.ok(Math.abs(tyreCurve(1) - 1) < 1e-9);
  assert.ok(tyreCurve(0.5) < 1 && tyreCurve(4) < 0.95 && tyreCurve(4) > 0.6);
});

test('hızlanma, son hız ve frenleme gerçekçi aralıkta', () => {
  for (const car of CARS) {
    const v = new Vehicle(buildSpec(car));
    const t100 = drive(v, ctl({ throttle: 1 }), 30, (q) => q.speed > 27.78);
    drive(v, ctl({ throttle: 1 }), 80); const top = v.speed * 3.6;
    v.reset(0, 0, 0, 27.78); drive(v, ctl({ brake: 1 }), 10, (q) => q.speed < 0.2);
    console.log(`${car.name.padEnd(14)} 0-100 ${t100.toFixed(1)}s  son hız ${top.toFixed(0)} km/s  100-0 ${v.z.toFixed(1)} m`);
    assert.ok(t100 > 2 && t100 < 11, `${car.name} 0-100 ${t100}`);
    assert.ok(top > 175 && top < 345, `${car.name} ${top}`);
    assert.ok(v.z > 24 && v.z < 50, `${car.name} fren ${v.z}`);
    assert.ok(Math.abs(v.x) < 0.5, 'düz frende sapma olmamalı');
  }
});

test('direksiyon doğru yöne döner ve yanal ivme tutunmayla sınırlıdır', () => {
  for (const car of CARS) for (const dir of [1, -1]) {
    const v = new Vehicle(buildSpec(car)); v.reset(0, 0, 0, 25);
    drive(v, ctl({ throttle: 0.4, steer: dir }), 2);
    assert.ok(Math.sign(v.h) === dir, `${car.name} yön`);
    assert.ok(Math.abs(v.ay) > 0.6 * G && Math.abs(v.ay) < 1.7 * G, `${car.name} ay=${v.ay / G}`);
    assert.ok(Math.abs(Math.atan2(v.vl, v.vf)) < 0.5, `${car.name} spin attı`);
  }
});

test('duran araç yerinde kalır, sayısal olarak kararlıdır', () => {
  const v = new Vehicle(buildSpec(CARS[0])); v.slopeF = 0.08;
  drive(v, ctl({ brake: 1 }), 10);
  assert.ok(Math.hypot(v.x, v.z) < 0.5 && Number.isFinite(v.h));
});

test('pistler kapalı, kendini kesmeyen ve duvarları geçerli', () => {
  for (const t of tracks) {
    let minR = 1e9; for (const k of t.K) minR = Math.min(minR, 1 / Math.abs(k || 1e-9));
    let maxS = 0; for (const s of t.S) maxS = Math.max(maxS, Math.abs(s));
    console.log(`${t.name}: ${t.length.toFixed(0)} m, en dar yarıçap ${minR.toFixed(0)} m, eğim %${(maxS * 100).toFixed(0)}`);
    assert.ok(minR > t.half + 4); assert.ok(maxS < 0.16);
    for (let i = 0; i < t.n; i += 3) for (let j = 0; j < t.n; j += 3) {
      const d = Math.min((i - j + t.n) % t.n, (j - i + t.n) % t.n) * t.ds;
      if (d > 90) assert.ok(Math.hypot(t.X[i] - t.X[j], t.Z[i] - t.Z[j]) > t.half * 2 + 5, `${t.id} ${i}-${j} çakışıyor`);
    }
  }
});

test('yapay zekâ her aracı her pistte temiz sürer', () => {
  for (const t of tracks) for (const car of CARS) {
    const w = new World(t, 2), e = w.add(buildSpec(car), { s: -20, skill: 0.97 }); w.started = true;
    let off = 0; while (!e.finished && w.time < 400) { w.step(); if (e.offTrack >= 3) off += DT; }
    console.log(`${t.id.padEnd(6)} ${car.name.padEnd(14)} ${e.laps.map((l) => l.t.toFixed(2)).join('  ')}  dışarı ${off.toFixed(1)}s çarpma ${w.hits.length}`);
    assert.ok(e.finished, 'tur bitmeli'); assert.ok(off < 1.5, `pist dışı ${off}`);
  }
});

test('6 araçlık yarış tamamlanır', () => {
  for (const t of tracks) {
    const w = new World(t, 2);
    for (let i = 0; i < 6; i++) w.add(buildSpec(CARS[i % 5]), { s: -12 - i * 9, lat: i % 2 ? 2.6 : -2.6, skill: 0.88 + i * 0.02 });
    w.started = true; while (w.cars.some((c) => !c.finished) && w.time < 500) w.step();
    console.log(t.id, w.order().map((c) => c.finishTime.toFixed(1)).join(' '), 'temas', w.hits.length);
    assert.ok(w.cars.every((c) => c.finished && Number.isFinite(c.veh.x)));
  }
});

test('lisans referans süreleri hesaplanabilir', () => {
  assert.ok(referenceTime(tracks[0], buildSpec(carById('marti')), 300, 900, 20) > 5);
});
