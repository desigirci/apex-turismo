import test from 'node:test';
import assert from 'node:assert/strict';
import { buildSpec } from '../src/physics.js';
import { CARS } from '../src/cars.js';
import { TRACKS, Track, trackDef } from '../src/track.js';
import { World, DT } from '../src/sim.js';

// Her araç dönüşümlü pistlerde, uç araçlar hepsinde; bir düz bir ters yön.
const ids = TRACKS.flatMap((t, i) => (i % 2 ? [t.id + '-r', t.id] : [t.id, t.id + '-r'])), T = Object.fromEntries(ids.map((id) => [id, new Track(trackDef(id))]));
const part = +(process.env.PART || 0), parts = +(process.env.PARTS || 1);
test('yapay zekâ her aracı temiz sürer', () => {
  let n = 0; const bad = [];
  CARS.forEach((car, i) => ids.forEach((id, k) => {
    if (!((i + k) % ids.length < 2 || (['marti', 'anka', 'alev', 'kasirga'].includes(car.id) && k % 2 === 0))) return; if (n++ % parts !== part) return;
    const w = new World(T[id], 1), e = w.add(buildSpec(car), { s: -20, skill: 0.97 }); w.started = true;
    let off = 0; while (!e.finished && w.time < 300) { w.step(); if (e.offTrack >= 3) off += DT; }
    console.log(`${id.padEnd(9)} ${car.name.padEnd(14)} ${e.best.toFixed(2)}  dışarı ${off.toFixed(1)}s çarpma ${w.hits.length}`);
    if (!e.finished || off > 1.5) bad.push(`${id} ${car.id} ${off.toFixed(1)}`);
  }));
  assert.deepEqual(bad, []);
});
