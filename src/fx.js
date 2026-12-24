// Lastik izi, duman, kıvılcım, sürüş çizgisi.
import * as THREE from 'three';
import { clamp } from './physics.js';

export class Skids {
  constructor(scene, max = 2400) {
    this.max = max; this.k = 0; this.last = new Map();
    const g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(max * 12); this.a = new Float32Array(max * 4);
    const idx = new Uint32Array(max * 6); for (let i = 0; i < max; i++) idx.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2], i * 6);
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('al', new THREE.BufferAttribute(this.a, 1)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, vertexShader: 'attribute float al; varying float v; void main(){ v=al; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }', fragmentShader: 'varying float v; void main(){ gl_FragColor=vec4(.012,.012,.013,v); }' });
    const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 1; scene.add(o);
  }
  add(key, x, y, z, h, alpha) {
    const l = this.last.get(key); if (alpha <= .02) { if (l) this.last.delete(key); return; }
    const w = .11, px = Math.cos(h) * w, pz = -Math.sin(h) * w, c = { x, y: y + .025, z, px, pz, alpha };
    if (!l) { this.last.set(key, c); return; }
    const d = Math.hypot(x - l.x, z - l.z); if (d < .35) return; if (d < 6) {
      const i = this.k++ % this.max;
      this.p.set([l.x + l.px, l.y, l.z + l.pz, l.x - l.px, l.y, l.z - l.pz, x + px, c.y, z + pz, x - px, c.y, z - pz], i * 12); this.a.set([l.alpha, l.alpha, alpha, alpha], i * 4);
      this.g.attributes.position.needsUpdate = this.g.attributes.al.needsUpdate = true;
    } this.last.set(key, c);
  }
}

/** Kameranın çevresinde sonsuz tekrar eden yağmur çizgileri */
export class Rain {
  constructor(scene, n, alpha) {
    const p = new Float32Array(n * 6), e = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const q = [Math.random(), Math.random(), Math.random()]; p.set([...q, ...q], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(e, 1));
    this.u = { t: { value: 0 }, c: { value: new THREE.Vector3() }, v: { value: new THREE.Vector3() }, al: { value: alpha } };
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: 'attribute float e; uniform float t; uniform vec3 c,v; varying float a; void main(){ vec3 B=vec3(34.,18.,34.); vec3 f=vec3(1.5,-19.,.8); vec3 w=mod(position*B+f*t-c,B)-B*.5+c; a=smoothstep(17.,6.,length(w.xz-c.xz))*smoothstep(.5,2.5,length(w-c)); w+=(f-v)*e*.022; gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }', fragmentShader: 'varying float a; uniform float al; void main(){ gl_FragColor=vec4(vec3(.62,.67,.72),a*al); }' });
    const o = this.o = new THREE.LineSegments(g, m); o.frustumCulled = false; o.renderOrder = 6; scene.add(o);
  }
  update(t, cam, vel) { this.u.t.value = t % 600; if (cam) this.u.c.value.copy(cam); if (vel) this.u.v.value.copy(vel); }
}

export class Particles {
  constructor(scene, light, max = 420) {
    this.max = max; this.k = 0; this.v = new Float32Array(max * 3); this.life = new Float32Array(max); this.dur = new Float32Array(max).fill(1); this.gv = new Float32Array(max); this.a0 = new Float32Array(max); this.s0 = new Float32Array(max); this.gr = new Float32Array(max);
    const g = this.g = new THREE.BufferGeometry(), A = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(max * s), s); g.setAttribute(n, a); return a; };
    this.pos = A('position', 3); this.col = A('col', 3); this.dat = A('dat', 2);
    this.m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { h: { value: 900 }, l: { value: light } }, vertexShader: 'attribute vec3 col; attribute vec2 dat; varying vec3 c; varying float a; uniform float h; void main(){ c=col; a=dat.y; vec4 p=modelViewMatrix*vec4(position,1.); gl_Position=projectionMatrix*p; gl_PointSize=min(dat.x*h/max(-p.z,.3),h*.6); }', fragmentShader: 'varying vec3 c; varying float a; uniform float l; void main(){ float d=length(gl_PointCoord-.5)*2.; float k=smoothstep(1.,.0,d); if(a<=0.||k<=0.) discard; gl_FragColor=vec4(pow(c,vec3(2.2))*(c.r>1.5?3.:l),a*k);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}' });
    const o = new THREE.Points(g, this.m); o.frustumCulled = false; o.renderOrder = 5; scene.add(o);
  }
  emit(x, y, z, vx, vy, vz, { life = 1.2, size = .8, grow = 2.2, alpha = .35, col = [.86, .87, .9], grav = 0 }) {
    const i = this.k++ % this.max; this.pos.setXYZ(i, x, y, z); this.v.set([vx, vy, vz], i * 3); this.life[i] = this.dur[i] = life; this.s0[i] = size; this.gr[i] = grow; this.a0[i] = alpha; this.gv[i] = grav; this.col.setXYZ(i, ...col);
  }
  smoke(x, y, z, vx, vz, k, dirt) { const r = () => Math.random() - .5; this.emit(x + r() * .3, y + .15, z + r() * .3, vx * .25 + r(), .5 + Math.random() * .8, vz * .25 + r(), dirt ? { life: .8, size: .6, alpha: .3 * k, col: [.42, .36, .24], grav: 1.2 } : { alpha: .24 * k, life: 1 + Math.random() * .7 }); }
  spray(x, y, z, vx, vz, k) { const r = () => Math.random() - .5; this.emit(x + r() * .5, y + .2, z + r() * .5, vx * .55 + r() * 1.5, .7 + Math.random() * 1.1, vz * .55 + r() * 1.5, { life: .55 + Math.random() * .5, size: .5, grow: 3.4, alpha: .13 * k, col: [.78, .82, .86], grav: .6 }); }
  flame(x, y, z, vx, vz) { for (let i = 0; i < 5; i++) this.emit(x, y, z, vx * .97 + (Math.random() - .5), .2, vz * .97 + (Math.random() - .5), { life: .07 + Math.random() * .07, size: .16, grow: 1.6, alpha: .9, col: [2.2, 1.35, .7] }); }
  spark(x, y, z, vx, vz, n) { for (let i = 0; i < n; i++) this.emit(x, y + .3 + Math.random() * .4, z, vx * .6 + (Math.random() - .5) * 8, Math.random() * 4, vz * .6 + (Math.random() - .5) * 8, { life: .3 + Math.random() * .35, size: .07, grow: 0, alpha: 1, col: [2.5, 1.5, .5], grav: 9 }); }
  update(dt, h) {
    this.m.uniforms.h.value = h;
    for (let i = 0; i < this.max; i++) { if (this.life[i] <= 0) { this.dat.setXY(i, 0, 0); continue; } this.life[i] -= dt; this.v[i * 3 + 1] -= this.gv[i] * dt; const u = 1 - this.life[i] / this.dur[i]; this.pos.setXYZ(i, this.pos.getX(i) + this.v[i * 3] * dt, this.pos.getY(i) + this.v[i * 3 + 1] * dt, this.pos.getZ(i) + this.v[i * 3 + 2] * dt); this.dat.setXY(i, this.s0[i] + this.gr[i] * u, Math.max(0, this.a0[i] * (1 - u))); }
    this.pos.needsUpdate = this.col.needsUpdate = this.dat.needsUpdate = true;
  }
}

/** Önünüzdeki ideal çizgi; renk o noktadaki hedef hıza göre yeşilden kırmızıya döner. */
export class DriveLine {
  constructor(scene, track, profile, N = 70) {
    Object.assign(this, { t: track, v: profile, N }); const g = this.g = new THREE.BufferGeometry(); this.p = new THREE.BufferAttribute(new Float32Array(N * 12), 3); this.c = new THREE.BufferAttribute(new Float32Array(N * 16), 4);
    const idx = []; for (let i = 0; i < N; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 1, i * 4 + 3, i * 4 + 2); g.setIndex(idx); g.setAttribute('position', this.p); g.setAttribute('color', this.c);
    this.o = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, toneMapped: false })); this.o.frustumCulled = false; this.o.renderOrder = 2; scene.add(this.o);
  }
  update(i0, speed) {
    const t = this.t, n = t.n, w = .2;
    for (let k = 0; k < this.N; k++) {
      const i = (i0 + 3 + k) % n, j = (i + 1) % n, P = (q, s) => [t.line.x[q] + t.TZ[q] * s * w, t.Y[q] + .03, t.line.z[q] - t.TX[q] * s * w];
      this.p.array.set([...P(i, 1), ...P(i, -1), ...P(j, 1), ...P(j, -1)], k * 12);
      // Bu noktaya kadar frenle inilebilecek hız ile karşılaştır
      const need = (speed * speed - this.v[i] ** 2) / (2 * Math.max(k * t.ds, 1)), r = clamp((need - 1.5) / 6, 0, 1), a = ((i % 3) === 2 ? 0 : .62) * clamp((this.N - k) / 25, 0, 1);
      for (let q = 0; q < 4; q++) this.c.array.set([r > .5 ? 1 : r * 2, r < .5 ? .85 : .85 * (1 - r) * 2, .12, a], k * 16 + q * 4);
    }
    this.p.needsUpdate = this.c.needsUpdate = true;
  }
}
