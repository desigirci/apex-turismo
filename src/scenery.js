// Pist çevresinin gerçekçi parçaları: fotoğraf dokuları, gökyüzü, ağaçlar, korkuluk, tribün, pit binası. Kaynaklar: assets/env/LICENSES.md
import * as THREE from 'three';
import { SSR } from './post.js';

/** Fotoğraftan gelen (ışıklandırması içinde) bitkilerin hava/saat rengi */
export const BAKE = { value: new THREE.Color(1, 1, 1) };
const V = THREE.Vector3, C = (h) => new THREE.Color(h);
const LIN = new Set(['grass-n', 'asphalt-n', 'sky-a', 'sky-b']);
const SETS = {
  common: ['asphalt', 'asphalt-n', 'concrete'],
  coast: ['sky-b', 'grass', 'grass-n', 'rock', 'sand', 'tree-c1', 'tree-c2', 'tree-c3', 'bush-c', 'grass-c1', 'grass-c2'],
  alpine: ['sky-a', 'grass', 'grass-n', 'rock', 'sand', 'tree-a1', 'tree-a2', 'tree-a3', 'bush-a', 'grass-a1', 'grass-a2'],
  city: ['f1', 'f2', 'f2e', 'f3', 'f3e', 'f4', 'f4e'],
};
const tex = {}, pend = {}, loader = new THREE.TextureLoader();
const load = (n) => (pend[n] ||= loader.loadAsync(new URL(`../assets/env/${n}.${n.startsWith('sky') ? 'jpg' : 'webp'}`, import.meta.url).href).then((t) => {
  if (!LIN.has(n)) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.userData.keep = true;
  if (n.startsWith('sky')) { t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; t.wrapT = THREE.ClampToEdgeWrapping; }
  if (/^(tree|bush|grass-[ac])/.test(n)) t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return (tex[n] = t);
}).catch((e) => { delete pend[n]; throw e; }));
/** Bir temanın tüm dokularını indirir; Session kurulmadan önce beklenmeli. */
export const loadScenery = (theme) => Promise.all([...SETS.common, ...SETS[theme]].map(load));
export const T = (n) => tex[n];

// ---- Gökyüzü (fotoğraf) ----
/** o: {tex, sun:[x,y,z], az: fotoğraftaki güneş açısı, fog, gain, sunCol} */
export function photoSky(o) {
  const s = new V(...o.sun).normalize(), yaw = Math.atan2(s.z, s.x) - o.az;
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, fog: false,
    uniforms: { map: { value: tex[o.tex] }, yaw: { value: yaw }, hor: { value: C(o.fog) }, gain: { value: o.gain ?? 1 }, sun: { value: s }, sc: { value: C(o.sunCol) }, disc: { value: o.disc ?? 6 } },
    vertexShader: 'varying vec3 d; void main(){ d=normalize(position); vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
    fragmentShader: `varying vec3 d; uniform sampler2D map; uniform float yaw,gain,disc; uniform vec3 hor,sun,sc;
      void main(){ vec3 v=normalize(d); float y=max(v.y,.004); vec2 uv=vec2(fract((atan(v.z,v.x)-yaw)/6.2831853+.5), 1.-(.5-asin(y)/3.14159265)/.53);
        vec3 c=pow(texture2D(map,uv).rgb,vec3(2.2))*3.*gain; c=mix(hor,c,smoothstep(.0,.075,v.y));
        float s=max(dot(v,sun),0.); c+=sc*(pow(s,900.)*disc+pow(s,60.)*.10);
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` });
  const q = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); q.frustumCulled = false; q.renderOrder = 9; return q;
}

// ---- Dünya koordinatlı ayrıntı dokusu ----
const AVG = { grass: [.1268, .1625, .0306], rock: [.2362, .1462, .0818], sand: [.2296, .1745, .1078], asphalt: [.1978, .1977, .1977], concrete: [.2713, .2411, .1632] };
/** Malzemenin rengini fotoğraf dokusunun dokusuyla çarpar. o: {map, size (m), amt, nrm, nk, splat} ; splat: köşe ağırlığı (kaya, kum, kar) */
export function detail(mat, { map, size = 3, amt = 1, nrm, nk = 1, splat = false, wet = 0 }) {
  mat.onBeforeCompile = (s) => {
    const u = s.uniforms; u.dMap = { value: tex[map] }; u.dAvg = { value: new V(...AVG[map]) }; u.dS = { value: 1 / size }; u.dA = { value: amt };
    if (nrm) { u.dNrm = { value: tex[nrm] }; u.dK = { value: nk }; }
    if (splat) { u.dRock = { value: tex.rock }; u.rAvg = { value: new V(...AVG.rock) }; u.dSand = { value: tex.sand }; u.sAvg = { value: new V(...AVG.sand) }; }
    if (wet) { Object.assign(u, SSR); u.uWet = { value: wet }; }
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP; ${splat ? 'attribute vec3 wt; varying vec3 vWt; varying vec3 vWN;' : ''}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvWP=(modelMatrix*vec4(transformed,1.)).xyz; ${splat ? 'vWt=wt; vWN=objectNormal;' : ''}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      varying vec3 vWP; uniform sampler2D dMap; uniform vec3 dAvg; uniform float dS,dA; ${nrm ? 'uniform sampler2D dNrm; uniform float dK;' : ''} ${splat ? 'uniform sampler2D dRock,dSand; uniform vec3 rAvg,sAvg; varying vec3 vWt; varying vec3 vWN;' : ''}
      vec3 two(sampler2D t, vec2 p, vec2 dx, vec2 dy){ const mat2 M=mat2(.8,.6,-.6,.8); return mix(textureGrad(t,p,dx,dy).rgb, textureGrad(t,M*p*.237+.37,M*dx*.237,M*dy*.237).rgb, .45); }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 px=dFdx(vWP), py=dFdy(vWP); vec3 dt=vec3(1.); ${splat ? 'if(vWt.x+vWt.y+vWt.z<.98)' : ''} dt=two(dMap,vWP.xz*dS,px.xz*dS,py.xz*dS)/dAvg; ${splat ? `if(vWt.x>.02){ vec3 an=abs(vWN); vec2 q=vWP.xz,a=px.xz,b=py.xz; if(an.y<=.72){ if(an.x>an.z){ q=vWP.zy;a=px.zy;b=py.zy; } else { q=vWP.xy;a=px.xy;b=py.xy; } } vec3 rk=two(dRock,q*.09,a*.09,b*.09)/rAvg; rk=mix(rk,textureGrad(dRock,vWP.xz*.013,px.xz*.013,py.xz*.013).rgb/rAvg,.4); dt=mix(dt,rk,vWt.x); }
        if(vWt.y>.02) dt=mix(dt,two(dSand,vWP.xz*.25,px.xz*.25,py.xz*.25)/sAvg,vWt.y); dt=mix(dt,vec3(1.),vWt.z);` : ''} diffuseColor.rgb*=mix(vec3(1.),dt,dA); }`);
    if (wet) s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
      uniform sampler2D ssrC,ssrD; uniform mat4 ssrVP; uniform float ssrOn,uWet,ssrT; uniform vec2 ssrNF; float gWet;
      float wh(vec2 p){ return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453); } float wn(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(wh(i),wh(i+vec2(1,0)),f.x),mix(wh(i+vec2(0,1)),wh(i+vec2(1,1)),f.x),f.y); }
      float ssrZ(vec2 q){ float d=texture2D(ssrD,q).x; return ssrNF.x*ssrNF.y/(ssrNF.y-d*(ssrNF.y-ssrNF.x)); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
      { float pd=wn(vWP.xz*.22)*.65+wn(vWP.xz*.9+7.)*.35; gWet=uWet*mix(.55,1.,smoothstep(.35,.62,pd)); diffuseColor.rgb*=1.-.5*uWet; roughnessFactor=mix(roughnessFactor,.09,gWet); }`)
      .replace('#include <opaque_fragment>', `if(ssrOn>.5){ vec3 I=normalize(vWP-cameraPosition), wN=normalize(mix(vec3(0.,1.,0.),inverseTransformDirection(normal,viewMatrix),.10+.25*(1.-gWet))), R=reflect(I,wN); R.y=max(R.y,.004); float F=(.035+.965*pow(1.-max(dot(-I,wN),0.),4.))*gWet;
        if(F>.02){ float t=.22*(1.+fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))))*.35),pt=0.; vec2 q; bool hit=false;
          for(int i=0;i<20;i++){ vec4 c=ssrVP*vec4(vWP+R*t,1.); q=c.xy/c.w*.5+.5; if(c.w<.1||q.x<0.||q.x>1.||q.y<0.||q.y>1.) break; float df=c.w-ssrZ(q); if(df>.02&&df<.35+t*.3){ hit=true; break; } pt=t; t*=1.3; }
          if(hit){ float a=pt,b=t; for(int i=0;i<4;i++){ float m=(a+b)*.5; vec4 c=ssrVP*vec4(vWP+R*m,1.); q=c.xy/c.w*.5+.5; if(c.w>ssrZ(q)) b=m; else a=m; } vec2 e=smoothstep(vec2(0.),vec2(.08),q)*smoothstep(vec2(0.),vec2(.08),1.-q); float sp=.0025+.004*(1.-gWet); vec3 cl=(min(texture2D(ssrC,q).rgb,vec3(14.))*2.+min(texture2D(ssrC,q+vec2(0.,sp)).rgb,vec3(14.))+min(texture2D(ssrC,q-vec2(0.,sp)).rgb,vec3(14.)))*.25; outgoingLight=mix(outgoingLight,cl,F*e.x*e.y); } } }
      #include <opaque_fragment>`);
    if (nrm) s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
      { float fd=clamp(1.-length(vViewPosition)/45.,0.,1.); vec2 gx=dFdx(vWP.xz)*dS,gy=dFdy(vWP.xz)*dS; if(fd>0.){ vec2 nn=(textureGrad(dNrm,vWP.xz*dS,gx,gy).xy*2.-1.)*dK*fd${splat ? '*(1.-vWt.z)' : ''}; normal=normalize(normal+(viewMatrix*vec4(nn.x,0.,-nn.y,0.)).xyz); } }`);
  };
  mat.customProgramCacheKey = () => `dt${nrm ? 1 : 0}${splat ? 1 : 0}${wet ? 1 : 0}`; return mat;
}

// ---- Çok açılı ağaç görüntüleri ----
const BB = `attribute vec4 iP; attribute vec3 iV; uniform float n,time,sz,y0,wind; varying vec2 vU; varying float vA,vB; 
  void bb(vec3 to, out vec3 w){ float az=atan(to.x,to.z); vec3 r=normalize(vec3(to.z,0.,-to.x)); float S=sz*iP.w; w=iP.xyz+r*position.x*S*iV.y+vec3(0.,position.y*S+y0*iP.w,0.);
    w.xz+=vec2(sin(time*1.3+iP.x*.7),cos(time*1.1+iP.z*.6))*wind*position.y*position.y*S; vU=vec2(position.x+.5,position.y); vA=fract(az/6.2831853+1.)*n; vB=iV.x; }`;
const CELL = `uniform sampler2D map; uniform vec2 grid; uniform float n; varying vec2 vU; varying float vA,vB;
  vec2 at(float k, vec2 u){ k=mod(k,n); vec2 c=vec2(mod(k,grid.x),floor(k/grid.x)); u=clamp(u,.012,.988); return vec2((c.x+u.x)/grid.x, 1.-(c.y+1.-u.y)/(grid.y*2.)); }
  // Önce yalnız saydamlık okunur; boş pikseller renk okunmadan elenir
  float alpha(out vec2 p, out vec2 dx, out vec2 dy){ vec2 g=vec2(1./grid.x,.5/grid.y),ux=dFdx(vU),uy=dFdy(vU); dx=ux*g; dy=uy*g; float f=fract(vA),k=floor(vA),w=n>1.5?smoothstep(.36,.64,f):0.,a=0.; const vec2 h=vec2(0.,.5);
    p=at(w>.5?k+1.:k,vU); if(w<1.) a+=(1.-w)*pow(textureGrad(map,at(k,vU)-h,dx,dy).g,.4545); if(w>0.) a+=w*pow(textureGrad(map,at(k+1.,vU)-h,dx,dy).g,.4545);
    return a*(1.+max(0.,log2(max(length(ux),length(uy))*512.))*.28); }`;
/** list: [x,y,z,ölçek,parlaklık,en]; meta: {n,cols,rows,size,y0,gain,wind} */
export function billboards(name, list, meta, sun, { shadow = true, max = list.length } = {}) {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1).translate(0, .5, 0); g.index = q.index; g.setAttribute('position', q.attributes.position);
  const p = new Float32Array(max * 4), v = new Float32Array(max * 3); list.forEach((a, i) => { p.set(a.slice(0, 4), i * 4); v.set([a[4] ?? 1, a[5] ?? 1, 0], i * 3); });
  const ip = new THREE.InstancedBufferAttribute(p, 4), iv = new THREE.InstancedBufferAttribute(v, 3); g.setAttribute('iP', ip); g.setAttribute('iV', iv); g.instanceCount = list.length;
  const u = { map: { value: tex[name] }, n: { value: meta.n }, grid: { value: new THREE.Vector2(meta.cols, meta.rows) }, sz: { value: meta.size }, y0: { value: meta.y0 }, time: { value: 0 }, wind: { value: meta.wind ?? .012 }, gain: { value: C(meta.gain ?? 0xffffff).multiplyScalar(meta.k ?? 1) }, sd: { value: new V(...sun).normalize() }, bake: BAKE };
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, alphaToCoverage: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u },
    vertexShader: `#include <common>\n#include <fog_pars_vertex>\n${BB}\nvoid main(){ vec3 w; bb(cameraPosition-iP.xyz,w); vec4 mvPosition=viewMatrix*vec4(w,1.); gl_Position=projectionMatrix*mvPosition;\n#include <fog_vertex>\n}`,
    fragmentShader: `#include <common>\n#include <fog_pars_fragment>\nuniform vec3 gain,bake; ${CELL}\nvoid main(){ vec2 p,dx,dy; float al=alpha(p,dx,dy),a=(al-.42)/max(fwidth(al),.0001)+.5; if(a<.02) discard; gl_FragColor=vec4(textureGrad(map,p,dx,dy).rgb*gain*bake*vB*mix(.72,1.06,vU.y),clamp(a,0.,1.));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; o.renderOrder = 3; o.castShadow = shadow; o.userData.time = u.time; o.userData.fill = { ip, iv, g, max };
  if (shadow) o.customDepthMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, wind: { value: 0 } }, vertexShader: `uniform vec3 sd; ${BB}\nvoid main(){ vec3 w; bb(sd,w); gl_Position=projectionMatrix*viewMatrix*vec4(w,1.); }`, fragmentShader: `#include <packing>\n${CELL}\nvoid main(){ vec2 p,dx,dy; if(alpha(p,dx,dy)<.45) discard; gl_FragColor=packDepthToRGBA(gl_FragCoord.z); }` });
  return o;
}
const tr = (size, y0, k, gain) => ({ n: 8, cols: 4, rows: 2, size, y0, k, gain });
export const TREES = {
  coast: [['tree-c1', tr(5.31, -.02, .85, 0xfff6dc), 1.25], ['tree-c2', tr(4.64, -.02, .85, 0xfff6dc), 1.2], ['tree-c3', tr(4.73, -.02, .8, 0xfff8e8), 1.6]],
  alpine: [['tree-a1', tr(9, -.09, .72, 0xe0f0d8), 1.15], ['tree-a2', tr(7.95, -.12, .72, 0xe0f0d8), 1.25], ['tree-a3', tr(6.03, -.15, .7, 0xe0f0d8), 1.3]],
};
export const BUSH = { coast: ['bush-c', tr(5.56, -.03, 1.1, 0xfff4d8)], alpine: ['bush-a', tr(5.56, -.03, .75, 0xe8f4dc)] };
export const TUFT = { coast: [['grass-c1', 0xf0f2b8, .85], ['grass-c2', 0xf0e8a8, .95]], alpine: [['grass-a1', 0xd0f4b0, .72], ['grass-a2', 0xd8f4b4, .82]] };

/** Yalnız odağın çevresindeki çim öbeklerini çizer. spots(k): [x,y,z,ölçek,parlaklık,en][] */
export class Tufts {
  constructor(scene, theme, sun, spots, chunks, view = 5) {
    this.view = view; this.n = chunks; this.at = -1; this.data = Array.from({ length: chunks }, (_, k) => spots(k)); const per = Math.max(...this.data.map((d) => d.length));
    this.sets = TUFT[theme].map(([n, gain, k], j) => { const o = billboards(n, [], { n: 2, cols: 2, rows: 1, size: j ? .33 : .31, y0: -.02, gain, k, wind: .05 }, sun, { shadow: false, max: per * (view * 2 + 1) }); scene.add(o); return o; });
  }
  update(chunk, t) {
    for (const o of this.sets) o.userData.time.value = t; if (chunk === this.at) return; this.at = chunk; const c = this.sets.map(() => 0);
    for (let d = -this.view; d <= this.view; d++) this.data[((chunk + d) % this.n + this.n) % this.n].forEach((a, i) => { const j = i % 4 === 3 ? 1 : 0, f = this.sets[j].userData.fill, k = c[j]++; f.ip.array.set(a.slice(0, 4), k * 4); f.iv.array.set([a[4], a[5], 0], k * 3); });
    this.sets.forEach((o, j) => { const f = o.userData.fill; f.g.instanceCount = c[j]; f.ip.needsUpdate = f.iv.needsUpdate = true; });
  }
}

// ---- Pist boyunca kesit (korkuluk vb.) ----
/** prof: [[dışa kayma, yükseklik], ...] */
export function extrude(t, lat, s, prof, mask) {
  const n = t.n, m = prof.length, pos = [], uv = [], idx = [];
  for (let q = 0; q <= n; q++) { const i = q % n, l = lat(i); prof.forEach(([d, y], j) => { const L = l + s * d; pos.push(t.X[i] + t.TZ[i] * L, t.Y[i] + y, t.Z[i] - t.TX[i] * L); uv.push(q * t.ds / 4, j / (m - 1)); });
    if (q < n && (!mask || mask(i))) for (let j = 0; j < m - 1; j++) { const a = q * m + j; if (s > 0) idx.push(a, a + m, a + 1, a + 1, a + m, a + m + 1); else idx.push(a, a + 1, a + m, a + 1, a + m + 1, a + m); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
/** Üç üst üste lastik; profil döndürme gövdesi. */
export function tyreStack() { const p = []; for (let k = 0; k < 4; k++) { const y = k * .25; p.push([.25, y + .01], [.33, y + .07], [.33, y + .18], [.25, y + .24]); } return new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), 9); }

// ---- Seyirci ----
/** Oturan/ayakta düşük poligonlu insanlar. spots: [x,y,z,ry,ayakta][] ; dönen nesne wave(t) ile hafifçe hareket eder. */
export function people(spots, merge, m4, R, { emissive = 0 } = {}) {
  const S = (r, a = 7, b = 5) => new THREE.SphereGeometry(r, a, b), B = (x, y, z) => new THREE.BoxGeometry(x, y, z);
  const skin = 0xffffff, cloth = [], body = [];
  const Y = (a, b, h, n) => new THREE.CylinderGeometry(a, b, h, n, 1, true);
  cloth.push({ g: Y(.17, .15, .52, 7), m: m4(0, .74, 0, 0, 0, 0, 1.15, 1, .75) }, { g: S(.175, 6, 4), m: m4(0, .98, 0, 0, 0, 0, 1.2, .5, .75) });
  for (const s of [1, -1]) cloth.push({ g: Y(.055, .05, .5, 4), m: m4(s * .24, .78, .1, -.7, 0, s * .15) });
  body.push({ g: S(.115, 7, 5), m: m4(0, 1.2, .02, 0, 0, 0, .9, 1.12, 1), c: skin }, { g: S(.122, 6, 4), m: m4(0, 1.245, -.015, 0, 0, 0, .95, 1, 1.02), c: 0x2a1c14 }, { g: B(.34, .13, .42), m: m4(0, .47, .2), c: 0x2c3444 }, { g: B(.32, .45, .13), m: m4(0, .22, .4), c: 0x2c3444 });
  const mk = (list) => { const o = new THREE.InstancedMesh(merge(list), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95, envMapIntensity: .5, emissive }), spots.length); o.castShadow = false; o.receiveShadow = true; return o; };
  const a = mk(cloth), b = mk(body), M = new THREE.Matrix4(), c = new THREE.Color(), base = [];
  const CL = [0xc8202c, 0xe8e6e0, 0x1d3f7a, 0x20242a, 0xe0a020, 0x3d6e4a, 0x7d8794, 0xb8c8d8, 0x8a3a2a, 0x4a4f5a, 0xf0f0ec, 0xc8202c], SK = [0xe0b090, 0xd09a78, 0xc08a66, 0xa87452, 0xe8bfa0];
  spots.forEach(([x, y, z, ry], i) => { const k = .94 + R() * .12; m4(x, y, z, 0, ry + (R() - .5) * .5, 0, k, k, k).toArray(M.elements); base.push([x, y, z, ry, k, R() * 6.28, R()]); a.setMatrixAt(i, M); b.setMatrixAt(i, M); a.setColorAt(i, c.set(CL[Math.floor(R() * CL.length)]).multiplyScalar(.7 + R() * .3)); b.setColorAt(i, c.set(SK[Math.floor(R() * SK.length)])); });
  const grp = new THREE.Group(); grp.add(a, b); return grp;
}

const box = (g, w, h, d, x, y, z, mat, cast = true) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; };
/** Kademeli beton tribün: -x piste bakar, z boyunca L metre. */
export function grandstand({ L = 46, rows = 9, night, std, merge, m4, R, steel, roof = 0xb7222b }) {
  const g = new THREE.Group(), conc = detail(std({ color: 0x9a9a96, roughness: .95 }), { map: 'concrete', size: 4 }), D = .82, H = .46, y0 = 1.5, seats = [], ppl = [];
  const shape = [[0, 0], [0, y0]]; for (let k = 0; k < rows; k++) shape.push([k * D, y0 + k * H], [(k + 1) * D, y0 + k * H]); const X = rows * D; shape.push([X, y0 + rows * H + .9], [X + .2, y0 + rows * H + .9], [X + .2, 0]);
  const sg = new THREE.ExtrudeGeometry(new THREE.Shape(shape.map(([x, y]) => new THREE.Vector2(x, y))), { depth: L, bevelEnabled: false }); sg.translate(0, 0, -L / 2); const base = new THREE.Mesh(sg, conc); base.castShadow = base.receiveShadow = true; g.add(base);
  const aisles = [-L / 2 + L / 4, 0, L / 2 - L / 4]; const free = (z) => aisles.every((a) => Math.abs(z - a) > .75);
  for (let k = 0; k < rows; k++) for (let z = -L / 2 + .6; z < L / 2 - .5; z += .54) if (free(z)) { seats.push([k * D + .5, y0 + k * H, z, Math.floor((z + L / 2) / 5.8) % 2]); if (R() < .78) ppl.push([k * D + .52, y0 + k * H - .06, z, -Math.PI / 2]); }
  const sm = new THREE.InstancedMesh(merge([{ g: new THREE.BoxGeometry(.4, .05, .44), m: m4(0, .4, 0) }, { g: new THREE.BoxGeometry(.05, .4, .44), m: m4(.2, .6, 0, 0, 0, -.12) }]), std({ vertexColors: true, roughness: .5 }), seats.length), c = new THREE.Color(), M = new THREE.Matrix4();
  seats.forEach(([x, y, z, q], i) => { sm.setMatrixAt(i, M.makeTranslation(x, y, z)); sm.setColorAt(i, c.set(q ? 0xb3202a : 0xd9dcdf)); }); sm.receiveShadow = true; g.add(sm);
  g.add(people(ppl, merge, m4, R, { emissive: night ? 0x1a1610 : 0 }));
  // Çatı: hafif eğik sac, makaslar ve arka kolonlar
  const top = y0 + rows * H + 3.9, W = X + 2.4, rf = std({ color: roof, roughness: .45, metalness: .3, side: THREE.DoubleSide }), r = box(g, W, .1, L + 1.6, X / 2 - .6, top + .35, 0, rf); r.rotation.z = -.07; box(g, .12, .5, L + 1.6, -1.8, top + .62, 0, std({ color: 0xf1f1ee }));
  const st = []; for (let z = -L / 2 + .4; z <= L / 2; z += (L - .8) / 5) { st.push({ g: new THREE.CylinderGeometry(.11, .13, top + .2, 8), m: m4(X + .45, (top + .2) / 2, z) }, { g: new THREE.BoxGeometry(W - .3, .16, .1), m: m4(X / 2 - .6, top + .2, z, 0, 0, -.07) }, { g: new THREE.BoxGeometry(W * .8, .09, .08), m: m4(X * .62, top - .45, z, 0, 0, .16) }); for (let q = 0; q < 5; q++) st.push({ g: new THREE.BoxGeometry(.06, .75 - q * .1, .06), m: m4(X - q * 1.2, top - .15 + q * .02, z, 0, 0, q % 2 ? .5 : -.5) }); }
  for (const y of [.55, 1.05]) st.push({ g: new THREE.CylinderGeometry(.025, .025, L, 5), m: m4(.05, y0 + y, 0, Math.PI / 2) }); for (let z = -L / 2; z <= L / 2; z += 1.9) st.push({ g: new THREE.CylinderGeometry(.025, .025, 1.1, 5), m: m4(.05, y0 + .55, z) });
  const so = new THREE.Mesh(merge(st), steel); so.castShadow = true; g.add(so);
  if (night) for (let z = -L / 2 + 5; z < L / 2; z += 9) box(g, .3, .06, 2.4, X * .4, top + .1, z, new THREE.MeshBasicMaterial({ color: C(0xfff0d8).multiplyScalar(2) }), false);
  return g;
}

/** İki katlı pit binası: -x piste bakar. signs: tabela dokusu üreten fonksiyon */
export function pitBuilding({ L = 72, night, std, steel, sign, merge, m4, R }) {
  const g = new THREE.Group(), D = 11, wall = detail(std({ color: 0xd9dadb, roughness: .8 }), { map: 'concrete', size: 5, amt: .6 }), dark = std({ color: 0x15171a, roughness: .7 }), n = Math.round(L / 6), w = L / n;
  box(g, D - 1.5, 4.1, L, D / 2 + .75, 2.05, 0, wall); box(g, D + 1.6, .35, L + 1, D / 2 - .4, 4.25, 0, wall); box(g, D - 2.6, 3.3, L - 2, D / 2 + 1.1, 6, 0, wall); box(g, D + 2.2, .22, L + 2, D / 2 - .5, 7.9, 0, std({ color: 0x2b3036, roughness: .5, metalness: .4 }));
  // Üst kat camları
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2a33, roughness: .06, metalness: .55, envMapIntensity: 1.3, emissive: night ? 0xffd9a0 : 0, emissiveIntensity: .35 }); box(g, .08, 2.5, L - 3, 2.36, 6.05, 0, glass, false);
  const st = [], mull = []; for (let z = -L / 2 + 1.6; z <= L / 2 - 1.5; z += 2) mull.push({ g: new THREE.BoxGeometry(.14, 2.6, .08), m: m4(2.32, 6.05, z) });
  for (const y of [.5, 1]) st.push({ g: new THREE.CylinderGeometry(.03, .03, L, 5), m: m4(-1, 4.4 + y, 0, Math.PI / 2) }); for (let z = -L / 2; z <= L / 2; z += 2) st.push({ g: new THREE.CylinderGeometry(.03, .03, 1, 5), m: m4(-1, 4.9, z) });
  const a = new THREE.Mesh(merge([...mull, ...st]), steel); g.add(a);
  // Garajlar: karanlık ağız, iç ışık, takım tabelası, alet dolabı
  const open = [], tools = [];
  for (let k = 0; k < n; k++) { const z = -L / 2 + w * (k + .5); open.push({ g: new THREE.PlaneGeometry(w - .9, 3), m: m4(1.44, 1.55, z, 0, -Math.PI / 2) }); const s = new THREE.Mesh(new THREE.PlaneGeometry(w - .9, .62), night ? new THREE.MeshBasicMaterial({ map: sign(k) }) : std({ map: sign(k), roughness: .5 })); s.position.set(1.42, 3.5, z); s.rotation.y = -Math.PI / 2; g.add(s);
    if (R() < .75) { tools.push({ g: new THREE.BoxGeometry(.5, .95, 1.1), m: m4(1.1, .5, z - w * .3), c: [0xb3202a, 0x1f4f9a, 0xd8a01c][k % 3] }); for (let q = 0; q < 3; q++) tools.push({ g: new THREE.CylinderGeometry(.33, .33, .25, 12), m: m4(1, .13 + q * .26, z + w * .3), c: 0x141415 }); } }
  const lit = new THREE.CanvasTexture(garage()); lit.colorSpace = THREE.SRGBColorSpace; const om = new THREE.Mesh(merge(open), new THREE.MeshBasicMaterial({ color: night ? 0x8a8474 : 0x3a3c3e })); g.add(om);
  open.forEach((_, k) => { if (k % 4 === 3) return; const p = new THREE.Mesh(new THREE.PlaneGeometry(w - .9, 3), new THREE.MeshBasicMaterial({ map: lit, color: night ? 0xffffff : 0xb0b0b0 })); p.position.set(1.4, 1.55, -L / 2 + w * (k + .5)); p.rotation.y = -Math.PI / 2; g.add(p); });
  const tm = new THREE.Mesh(merge(tools), std({ vertexColors: true, roughness: .5 })); tm.castShadow = true; g.add(tm);
  const ppl = []; for (let i = 0; i < 26; i++) ppl.push([-.4 + R() * .4, 4.42, (R() - .5) * (L - 4), -Math.PI / 2]); for (let i = 0; i < 14; i++) ppl.push([R() * .9 - .2, .02, (R() - .5) * (L - 4), -Math.PI / 2 + (R() - .5)]); g.add(people(ppl, merge, m4, R, { emissive: night ? 0x1a1610 : 0 }));
  return g;
}
function garage() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 300; const x = c.getContext('2d'), gr = x.createLinearGradient(0, 0, 0, 300); gr.addColorStop(0, '#d8dbdd'); gr.addColorStop(.1, '#8c9296'); gr.addColorStop(.7, '#565b60'); gr.addColorStop(1, '#33363a'); x.fillStyle = gr; x.fillRect(0, 0, 512, 300);
  x.fillStyle = '#fff'; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(90 + i * 140, 20); x.lineTo(160 + i * 140, 20); x.lineTo(150 + i * 140, 30); x.lineTo(100 + i * 140, 30); x.fill(); }
  x.fillStyle = '#3c4146'; x.fillRect(60, 70, 392, 130); x.fillStyle = '#a8242c'; x.fillRect(80, 120, 90, 80); x.fillStyle = '#25282c'; x.fillRect(190, 100, 110, 100); x.fillStyle = '#c9cdd0'; x.fillRect(320, 90, 110, 60);
  for (let i = 0; i < 5; i++) { x.strokeStyle = 'rgba(0,0,0,.4)'; x.strokeRect(80, 120 + i * 16, 90, 16); } x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.ellipse(256, 262, 190, 22, 0, 0, 7); x.fill();
  // Kapalı örtülü araç
  x.fillStyle = '#7c8288'; x.beginPath(); x.moveTo(90, 262); x.bezierCurveTo(90, 200, 130, 205, 175, 195); x.bezierCurveTo(200, 150, 312, 150, 337, 195); x.bezierCurveTo(382, 205, 422, 200, 422, 262); x.fill(); const s = x.createLinearGradient(0, 150, 0, 262); s.addColorStop(0, 'rgba(255,255,255,.35)'); s.addColorStop(1, 'rgba(0,0,0,.5)'); x.fillStyle = s; x.fill(); return c;
}
/** Flama direği (rüzgârda dalgalanan) */
export function flags(spots, m4, merge, steel) {
  const g = new THREE.Group(), p = new THREE.InstancedMesh(new THREE.CylinderGeometry(.04, .06, 8, 7).translate(0, 4, 0), steel, spots.length), t = { value: 0 }, M = new THREE.Matrix4(), F = new THREE.PlaneGeometry(2.2, 1.35, 14, 4).translate(1.12, 7.2, 0);
  const m = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: .9 }); m.onBeforeCompile = (s) => { s.uniforms.ft = t; s.vertexShader = 'uniform float ft;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z+=sin(position.x*3.2-ft*6.+instanceMatrix[3].z)*.16*position.x*.6; transformed.y-=position.x*.06;'); };
  const f = new THREE.InstancedMesh(F, m, spots.length), c = new THREE.Color(); spots.forEach(([x, y, z, ry, col], i) => { p.setMatrixAt(i, M.makeTranslation(x, y, z)); f.setMatrixAt(i, m4(x, y, z, 0, ry, 0)); f.setColorAt(i, c.set(col)); }); f.castShadow = p.castShadow = true; f.frustumCulled = p.frustumCulled = false; g.add(p, f); g.userData.time = t; return g;
}
