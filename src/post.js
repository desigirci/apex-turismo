// Görüntü işleme: HDR hedef, ortam gölgesi (SSAO), ışık taşması (bloom), hareket bulanıklığı, güneş parlaması, renk ayarı, FXAA; ayrıca araç için canlı yansıma küpü.
import * as THREE from 'three';

const VERT = 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }';
const mat = (uniforms, fragmentShader, o = {}) => new THREE.ShaderMaterial({ uniforms, vertexShader: VERT, fragmentShader, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
const V = (v) => ({ value: v });

/** Yol malzemesinin okuduğu ortak değerler: bir önceki karenin rengi ve derinliği (ekran uzayı yansıma) */
export const SSR = { ssrC: V(null), ssrD: V(null), ssrVP: V(new THREE.Matrix4()), ssrOn: V(0), ssrNF: V(new THREE.Vector2(.1, 1000)), ssrT: V(0) };

export class Post {
  constructor(renderer) {
    this.r = renderer; this.q = -1; this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1); this.scene = new THREE.Scene();
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 2, 0, 0, 2], 2));
    this.tri = new THREE.Mesh(g); this.tri.frustumCulled = false; this.scene.add(this.tri); this.prevVP = new THREE.Matrix4(); this.vp = new THREE.Matrix4(); this.size = new THREE.Vector2(); this.flip = 0; this.fresh = true;
    this.mAO = mat({ tD: V(null), px: V(new THREE.Vector2()), nf: V(new THREE.Vector2()), pr: V(new THREE.Vector4()) }, `varying vec2 u; uniform sampler2D tD; uniform vec2 px,nf; uniform vec4 pr;
      float lz(vec2 q){ float d=texture2D(tD,q).x; return nf.x*nf.y/(nf.y-d*(nf.y-nf.x)); }
      vec3 vp(vec2 q,float z){ return vec3((q*2.-1.)*pr.xy*z,z); }
      // Derinlik en yakın pikselden okunur; konum da aynı pikselin merkezinden hesaplanmazsa düz yolda bantlar oluşur
      vec3 P(vec2 q){ q=(floor(q/px)+.5)*px; return vp(q,lz(q)); }
      void main(){ vec2 c=u+px*.25; vec3 p=P(c); float z=p.z; if(z>90.){ gl_FragColor=vec4(1.); return; }
        vec3 a=P(c+vec2(px.x,0.))-p,a2=p-P(c-vec2(px.x,0.)),b=P(c+vec2(0.,px.y))-p,b2=p-P(c-vec2(0.,px.y));
        if(abs(a2.z)<abs(a.z)) a=a2; if(abs(b2.z)<abs(b.z)) b=b2; vec3 n=normalize(cross(b,a)); if(n.z>0.) n=-n;
        float rot=6.2831853*fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715)))), R=mix(.55,1.6,clamp(z/40.,0.,1.)), sr=min(R/(z*pr.y*2.),.16), oc=0.;
        for(int i=0;i<10;i++){ float f=(float(i)+.5)/10.,an=rot+float(i)*2.39996; vec2 q=u+vec2(cos(an)*pr.y/pr.x,sin(an))*sr*sqrt(f); vec3 v=P(q)-p; float d=length(v); oc+=max(0.,dot(v/max(d,.001),n)-.1)*(1.-smoothstep(R*.6,R*1.5,d)); }
        float k=1.-clamp(oc/10.*2.3,0.,.85); gl_FragColor=vec4(mix(k,1.,smoothstep(50.,90.,z)),z/100.,0.,1.); }`);
    this.mBlur = mat({ t: V(null), px: V(new THREE.Vector2()) }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; void main(){ vec4 c=texture2D(t,u); float s=c.x,w=1.; for(int x=-1;x<=2;x++) for(int y=-1;y<=2;y++){ vec2 q=texture2D(t,u+(vec2(x,y)-.5)*px).xy; float k=max(0.,1.-abs(q.y-c.y)*60./(c.y*8.+.15)); s+=q.x*k; w+=k; } gl_FragColor=vec4(s/w,c.y,0.,1.); }`);
    this.mDown = mat({ t: V(null), px: V(new THREE.Vector2()), first: V(0), th: V(1) }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float first,th;
      vec3 S(vec2 o){ vec3 c=min(texture2D(t,u+o*px).rgb,vec3(60.)); if(first>.5){ float l=max(c.r,max(c.g,c.b)); c*=max(l-th,0.)/max(l,.001); c/=1.+max(c.r,max(c.g,c.b))*.25; } return c; }
      void main(){ vec3 c=S(vec2(0.))*.125+(S(vec2(-1.,-1.))+S(vec2(1.,-1.))+S(vec2(-1.,1.))+S(vec2(1.,1.)))*.125+(S(vec2(-2.,0.))+S(vec2(2.,0.))+S(vec2(0.,-2.))+S(vec2(0.,2.)))*.0625+(S(vec2(-2.,-2.))+S(vec2(2.,-2.))+S(vec2(-2.,2.))+S(vec2(2.,2.)))*.03125; gl_FragColor=vec4(c,1.); }`);
    this.mUp = mat({ t: V(null), px: V(new THREE.Vector2()), k: V(1) }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform float k; void main(){ vec3 c=texture2D(t,u).rgb*4.; c+=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*2.; c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb; gl_FragColor=vec4(c/16.*k,1.); }`, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.mOut = mat({ t: V(null), tD: V(null), ao: V(null), bl: V(null), aoOn: V(0), bk: V(.05), inv: V(new THREE.Matrix4()), prv: V(new THREE.Matrix4()), mb: V(0), ex: V(1), sun: V(new THREE.Vector3(0, 0, -1)), sc: V(new THREE.Color()), tm: V(0), vig: V(.28), sat: V(1.06), ca: V(0), px: V(new THREE.Vector2()), warm: V(new THREE.Vector3(1, 1, 1)), asp: V(1) }, `varying vec2 u; uniform sampler2D t,tD,ao,bl; uniform float aoOn,bk,mb,ex,tm,vig,sat,ca,asp; uniform mat4 inv,prv; uniform vec3 sun,sc,warm; uniform vec2 px;
      vec3 rrt(vec3 v){ vec3 a=v*(v+.0245786)-.000090537; vec3 b=v*(.983729*v+.4329510)+.238081; return a/b; }
      vec3 aces(vec3 c){ const mat3 I=mat3(.59719,.07600,.02840,.35458,.90834,.13383,.04823,.01566,.83777); const mat3 O=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602); c*=ex/.6; return clamp(O*rrt(I*c),0.,1.); }
      float ign(vec2 p){ return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715)))); }
      float ghost(vec2 p,vec2 c,float r){ vec2 d=(p-c)*vec2(asp,1.); return smoothstep(r,r*.72,length(d))*.6+smoothstep(r*1.02,r*.95,length(d))*smoothstep(r*.8,r*.98,length(d)); }
      void main(){ vec4 c0=texture2D(t,u); vec3 c=c0.rgb; float n=ign(gl_FragCoord.xy);
        if(ca>0.){ vec2 o=(u-.5)*dot(u-.5,u-.5)*ca; c.r=texture2D(t,u+o).r; c.b=texture2D(t,u-o).b; }
        if(mb>0.&&c0.a>.4){ float d=texture2D(tD,u).x; vec4 w=inv*vec4(vec3(u,d)*2.-1.,1.); w/=w.w; vec4 q=prv*w; vec2 v=(u-(q.xy/q.w*.5+.5))*mb; float l=length(v); v*=min(1.,.045/max(l,1e-5)); if(l>.0008){ vec3 s=c; float k=1.; for(int i=0;i<7;i++){ vec4 a=texture2D(t,clamp(u+v*((float(i)+n)/7.-.5),px,1.-px)); float g=smoothstep(.3,.8,a.a); s+=min(a.rgb,vec3(12.))*g; k+=g; } c=s/k; } }
        if(aoOn>.5) c*=texture2D(ao,u).x;
        c+=texture2D(bl,u).rgb*bk;
        if(sun.z>0.){ float vis=0.; for(int i=0;i<6;i++){ float a=float(i)*1.047; vis+=step(.99999,texture2D(tD,clamp(sun.xy+vec2(cos(a)/asp,sin(a))*.012,vec2(.001),vec2(.999))).x); } vis*=sun.z/6.;
          if(vis>0.){ vec2 d=(u-sun.xy)*vec2(asp,1.); float l=length(d),an=atan(d.y,d.x); vec3 f=sc*(.20*exp(-l*4.5)+.10*exp(-abs(d.y)*70.)*exp(-abs(d.x)*2.6)+.10*exp(-l*9.)*(.6+.4*sin(an*12.+3.)*sin(an*7.)));
            vec2 ax=vec2(.5)-sun.xy; f+=vec3(.10,.22,.12)*ghost(u,sun.xy+ax*1.45,.05)*.16+vec3(.25,.12,.06)*ghost(u,sun.xy+ax*1.75,.09)*.12+vec3(.08,.12,.26)*ghost(u,sun.xy+ax*2.3,.16)*.10; c+=f*vis; } }
        if(tm>.5) c=aces(c); else c=min(c*ex,1.);
        c=pow(c,vec3(1./2.2)); float lu=dot(c,vec3(.2126,.7152,.0722)); c=mix(vec3(lu),c,sat)*mix(vec3(1.),warm,smoothstep(.15,.9,lu)); c=mix(c,c*c*(3.-2.*c),.16);
        vec2 e=(u-.5)*vec2(1.,.85); c*=1.-vig*smoothstep(.12,.62,dot(e,e)*1.6); c+=(n-.5)/160.; gl_FragColor=vec4(c,1.); }`);
    this.mAA = mat({ t: V(null), px: V(new THREE.Vector2()) }, `varying vec2 u; uniform sampler2D t; uniform vec2 px; float L(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
      void main(){ vec3 m=texture2D(t,u).rgb; float a=L(texture2D(t,u+vec2(-1.,-1.)*px).rgb),b=L(texture2D(t,u+vec2(1.,-1.)*px).rgb),c=L(texture2D(t,u+vec2(-1.,1.)*px).rgb),d=L(texture2D(t,u+px).rgb),M=L(m); float lo=min(M,min(min(a,b),min(c,d))),hi=max(M,max(max(a,b),max(c,d)));
        if(hi-lo<max(.045,hi*.11)){ gl_FragColor=vec4(m,1.); return; } vec2 D=vec2(-((a+b)-(c+d)),(a+c)-(b+d)); float r=max((a+b+c+d)*.03125,.0078125); D=clamp(D/(min(abs(D.x),abs(D.y))+r),-8.,8.)*px; vec3 A=.5*(texture2D(t,u-D/6.).rgb+texture2D(t,u+D/6.).rgb),B=A*.5+.25*(texture2D(t,u-D*.5).rgb+texture2D(t,u+D*.5).rgb); float l=L(B); gl_FragColor=vec4(l<lo||l>hi?A:B,1.); }`);
  }
  free() { for (const k of ['A', 'B', 'ao', 'ao2', 'ldr']) { if (this[k]) { this[k].depthTexture?.dispose(); this[k].dispose(); this[k] = null; } } for (const m of this.mips || []) m.dispose(); this.mips = null; this.w = 0; SSR.ssrC.value = SSR.ssrD.value = null; SSR.ssrOn.value = 0; }
  /** q: 1 = hafif (telefon), 2 = bloom+bulanıklık, 3 = ayrıca SSAO ve ekran yansıması */
  setup(q) {
    const s = this.r.getDrawingBufferSize(this.size), w = s.x, h = s.y; if (w === this.w && h === this.h && q === this.q) return; this.free(); this.w = w; this.h = h; this.q = q; this.fresh = true; if (q < 1 || !w || !h) return;
    const T = (a, b, o = {}) => new THREE.WebGLRenderTarget(Math.max(1, a | 0), Math.max(1, b | 0), { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false, ...o }), hdr = () => { const t = T(w, h, { depthBuffer: true, samples: q > 1 ? 4 : 0 }); t.depthTexture = new THREE.DepthTexture(w, h, THREE.UnsignedIntType); return t; };
    this.A = hdr(); if (q > 2) { this.B = hdr(); this.ao = T(w / 2, h / 2, { type: THREE.UnsignedByteType, minFilter: THREE.LinearFilter }); this.ao2 = this.ao.clone(); }
    this.mips = []; for (let i = 0, a = w / (q > 1 ? 2 : 4), b = h / (q > 1 ? 2 : 4); i < (q > 1 ? 6 : 4) && b > 8; i++, a /= 2, b /= 2) this.mips.push(T(a, b)); this.ldr = T(w, h, { type: THREE.UnsignedByteType });
  }
  /** Kamera kesmesi: önceki kareyi unut */
  cut() { this.fresh = true; }
  pass(m, to) { this.tri.material = m; this.r.setRenderTarget(to); this.r.render(this.scene, this.cam); }
  /** o: {dt, exposure, sun: yön, sunCol, blur, bloom, th, sat, vig, warm, tone} */
  render(scene, cam, o = {}) {
    const r = this.r; if (this.q < 1 || !this.A) { r.setRenderTarget(null); r.render(scene, cam); return; }
    const ac = r.autoClear, sa = r.shadowMap.autoUpdate; let cur = this.A, prev = null; if (this.B) { this.flip ^= 1; cur = this.flip ? this.B : this.A; prev = this.flip ? this.A : this.B; }
    cam.updateMatrixWorld(); this.vp.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); SSR.ssrOn.value = prev && !this.fresh ? 1 : 0; if (prev) { SSR.ssrC.value = prev.texture; SSR.ssrD.value = prev.depthTexture; SSR.ssrVP.value.copy(this.vp); SSR.ssrNF.value.set(cam.near, cam.far); SSR.ssrT.value = (SSR.ssrT.value + 1) % 64; }
    r.setRenderTarget(cur); r.render(scene, cam); r.shadowMap.autoUpdate = false; r.autoClear = false; SSR.ssrC.value = SSR.ssrD.value = null; SSR.ssrOn.value = 0;
    if (this.ao) { const u = this.mAO.uniforms, t = Math.tan(cam.fov * Math.PI / 360); u.tD.value = cur.depthTexture; u.px.value.set(1 / this.w, 1 / this.h); u.nf.value.set(cam.near, cam.far); u.pr.value.set(t * cam.aspect, t, 0, 0); this.pass(this.mAO, this.ao); this.mBlur.uniforms.t.value = this.ao.texture; this.mBlur.uniforms.px.value.set(2 / this.w, 2 / this.h); this.pass(this.mBlur, this.ao2); }
    let src = cur; const D = this.mDown.uniforms; this.mips.forEach((m, i) => { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); D.first.value = i ? 0 : 1; D.th.value = o.th ?? 1.1; this.pass(this.mDown, m); src = m; });
    const U = this.mUp.uniforms; for (let i = this.mips.length - 1; i > 0; i--) { U.t.value = this.mips[i].texture; U.px.value.set(1 / this.mips[i].width, 1 / this.mips[i].height); U.k.value = .9; this.pass(this.mUp, this.mips[i - 1]); }
    const m = this.mOut.uniforms; m.t.value = cur.texture; m.tD.value = cur.depthTexture; m.ao.value = this.ao2?.texture || null; m.aoOn.value = this.ao2 ? 1 : 0; m.bl.value = this.mips[0].texture; m.bk.value = o.bloom ?? .12; m.ex.value = o.exposure ?? r.toneMappingExposure; m.tm.value = o.tone ?? 1; m.sat.value = o.sat ?? 1.06; m.vig.value = o.vig ?? .28; m.warm.value.set(...(o.warm || [1, 1, 1])); m.asp.value = this.w / this.h; m.px.value.set(1 / this.w, 1 / this.h);
    m.inv.value.copy(this.vp).invert(); m.prv.value.copy(this.fresh ? this.vp : this.prevVP); m.mb.value = this.fresh || !o.dt ? 0 : (this.q > 1 ? o.blur ?? 0 : 0) * Math.min(1.5, (1 / 60) / o.dt); m.ca.value = o.ca ?? 0;
    if (o.sun) { const p = this._v ||= new THREE.Vector4(); p.set(o.sun.x, o.sun.y, o.sun.z, 0).applyMatrix4(this.vp); const x = p.x / p.w * .5 + .5, y = p.y / p.w * .5 + .5, e = Math.max(Math.abs(x - .5), Math.abs(y - .5)); m.sun.value.set(x, y, p.w > 0 && e < .5 ? 1 : 0); m.sc.value.set(o.sunCol ?? 0xffffff).multiplyScalar(o.flare ?? 1); } else m.sun.value.z = 0;
    this.pass(this.mOut, this.ldr); this.mAA.uniforms.t.value = this.ldr.texture; this.mAA.uniforms.px.value.set(1 / this.w, 1 / this.h); this.pass(this.mAA, null);
    this.prevVP.copy(this.vp); this.fresh = false; r.autoClear = ac; r.shadowMap.autoUpdate = sa;
  }
}

/** Oyuncu aracının çevresini her karede bir yüz olmak üzere küpe çizer, 6 karede bir yumuşatılmış yansıma üretir. Yalnız 1. katmandaki nesneler görünür. */
export class LiveEnv {
  constructor(renderer, size = 256) {
    this.r = renderer; this.rt = new THREE.WebGLCubeRenderTarget(size, { type: THREE.HalfFloatType, generateMipmaps: false }); this.cube = new THREE.CubeCamera(.4, 5000, this.rt); this.cube.coordinateSystem = renderer.coordinateSystem; this.cube.updateCoordinateSystem(); for (const c of this.cube.children) c.layers.set(1); this.pm = new THREE.PMREMGenerator(renderer); this.i = 0; this.out = [null, null]; this.k = 0;
  }
  /** Yeni yansıma dokusu hazırsa döndürür */
  step(scene, x, y, z, faces = 1) {
    const r = this.r, sa = r.shadowMap.autoUpdate, tm = r.toneMapping; r.shadowMap.autoUpdate = false; r.toneMapping = THREE.NoToneMapping; let done = null;
    for (let q = 0; q < faces; q++) { if (this.i === 0) { this.cube.position.set(x, y, z); this.cube.updateMatrixWorld(true); } r.setRenderTarget(this.rt, this.i); r.render(scene, this.cube.children[this.i]); if (++this.i > 5) { this.i = 0; this.k ^= 1; this.out[this.k] = this.pm.fromCubemap(this.rt.texture, this.out[this.k]); done = this.out[this.k].texture; } }
    r.setRenderTarget(null); r.shadowMap.autoUpdate = sa; r.toneMapping = tm; return done;
  }
  dispose() { this.rt.dispose(); this.pm.dispose(); for (const o of this.out) o?.dispose(); }
}
