// Planet 9 — WebGL instrument: thermal lens, isotype, orbits, terraforming planet.
import * as THREE from 'three';
import { SVGLoader } from './vendor/SVGLoader.js';

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const ACID = 0xD6FF01;

/* ---------- shaders ---------- */
const GLSL_COMMON = /* glsl */`
uniform float uTime; uniform vec2 uLens; uniform float uLensR; uniform float uReveal;
float h31(vec3 p){ p=fract(p*.1031); p+=dot(p,p.yzx+33.33); return fract((p.x+p.y)*p.z); }
float vnoise(vec3 p){ vec3 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),
             mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z); }
vec3 ramp(float t){
  vec3 c0=vec3(.035,.010,.090), c1=vec3(.300,.030,.480), c2=vec3(.478,.071,.788),
       c3=vec3(.878,.078,.549), c4=vec3(1.,.353,.122), c5=vec3(1.,.86,.12);
  t=clamp(t,0.,1.)*5.;
  if(t<1.) return mix(c0,c1,t); if(t<2.) return mix(c1,c2,t-1.); if(t<3.) return mix(c2,c3,t-2.);
  if(t<4.) return mix(c3,c4,t-3.); return mix(c4,c5,t-4.);
}
float lensMask(){ float d=distance(gl_FragCoord.xy,uLens); return max(1.-smoothstep(uLensR*.9,uLensR,d),uReveal); }
`;

const VERT = /* glsl */`
uniform float uGrow;
varying vec3 vN; varying vec3 vW; varying vec3 vV; varying vec2 vUv; varying float vH;
void main(){
  vec3 p=position; vec3 n=normal; vH=0.;
  #ifdef BLOCKS
    vH=p.z; p.z*=uGrow;
  #endif
  vec4 lp=vec4(p,1.);
  #ifdef USE_INSTANCING
    lp=instanceMatrix*lp; n=mat3(instanceMatrix)*n;
  #endif
  vec4 w=modelMatrix*lp; vW=w.xyz; vN=normalize(mat3(modelMatrix)*n);
  vV=normalize(cameraPosition-w.xyz); vUv=uv;
  gl_Position=projectionMatrix*viewMatrix*w;
}`;

const FRAG = /* glsl */`
precision highp float;
${GLSL_COMMON}
uniform float uFade; uniform float uFlat; uniform float uBias; uniform sampler2D uMap;
varying vec3 vN; varying vec3 vW; varying vec3 vV; varying vec2 vUv; varying float vH;
void main(){
  vec3 n=normalize(vN);
  if(uFlat>.5) n=normalize(cross(dFdx(vW),dFdy(vW)));
  vec3 V=normalize(vV);
  if(dot(n,V)<0.) n=-n;
  float ndl=dot(n,normalize(vec3(.45,.7,.55)))*.5+.5;
  float fr=pow(1.-max(dot(n,V),0.),2.4);
  float nz=vnoise(vW*1.5+vec3(0.,uTime*.11,uTime*.05));
  float heat=.02+.66*pow(ndl,1.35)+.30*nz+.22*fr+uBias;
  vec3 dark=vec3(.026,.024,.032)+vec3(.105,.105,.118)*fr+vec3(.022)*ndl;
  #ifdef BLOCKS
    heat=mix(heat,.22+.8*vH,.55);
    dark+=vec3(.84,1.,0.)*smoothstep(.92,1.,vH)*.16;
  #endif
  #ifdef MAP
    float m=texture2D(uMap,vUv*vec2(2.,1.)+vec2(uTime*.012,0.)).r;
    heat=mix(.16,.96,m)*(.55+.45*ndl);
    dark+=vec3(.84,1.,0.)*m*(.18+.62*ndl);
  #endif
  float mask=lensMask();
  float sl=.93+.07*sin(gl_FragCoord.y*1.7);
  vec3 col=mix(dark,ramp(heat)*sl,mask);
  gl_FragColor=vec4(col,uFade);
}`;

const GRID_FRAG = /* glsl */`
precision highp float;
${GLSL_COMMON}
uniform float uFade; varying vec3 vW; varying vec2 vUv;
void main(){
  vec2 g=vUv*vec2(40.,20.); vec2 f=fract(g); vec2 d=min(f,1.-f); vec2 w=fwidth(g)*1.2;
  float l=1.-min(smoothstep(0.,w.x,d.x),smoothstep(0.,w.y,d.y));
  float mask=lensMask();
  float nz=vnoise(vW*.5+vec3(0.,uTime*.1,0.));
  vec3 th=ramp(.25+.65*nz);
  vec3 col=mix(vec3(.84,1.,0.)*l,th*(.55+.6*l),mask);
  float a=mix(l*.75,.85,mask)*uFade;
  gl_FragColor=vec4(col,a);
}`;

export function createGL(canvas, { coarse = false } = {}) {
  const DPR = Math.min(window.devicePixelRatio || 1, coarse ? 1.5 : 2);
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x000000, 0);
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
  cam.position.set(0, 0, 9);

  const U = { uTime: { value: 0 }, uLens: { value: new THREE.Vector2(-9999, -9999) }, uLensR: { value: 150 }, uReveal: { value: 0 } };
  const thermal = (opt = {}) => new THREE.ShaderMaterial({
    vertexShader: VERT, fragmentShader: FRAG, transparent: true, side: opt.side ?? THREE.FrontSide,
    defines: opt.defines || {},
    uniforms: { ...U, uFade: { value: 1 }, uFlat: { value: opt.flat ? 1 : 0 }, uBias: { value: opt.bias || 0 }, uGrow: { value: 1 }, uMap: { value: opt.map || null } },
  });
  const lineMat = (o = 1) => new THREE.LineBasicMaterial({ color: ACID, transparent: true, opacity: o, depthWrite: false });

  /* ---------- isotype (the 9: planet + moon) ---------- */
  const isoG = new THREE.Group(); scene.add(isoG);
  const isoMats = []; let moon = null;
  async function loadIso(url) {
    const txt = await (await fetch(url)).text();
    const data = new SVGLoader().parse(txt);
    const inner = new THREE.Group();
    data.paths.forEach((path) => {
      const shapes = SVGLoader.createShapes(path);
      const geo = new THREE.ExtrudeGeometry(shapes, { depth: 26, bevelEnabled: true, bevelThickness: 7, bevelSize: 4, bevelSegments: 4, curveSegments: coarse ? 18 : 30 });
      geo.computeBoundingBox();
      const c = geo.boundingBox.getCenter(new THREE.Vector3());
      geo.translate(-c.x, -c.y, -c.z);
      const mat = thermal({ side: THREE.DoubleSide });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(c.x - 160.4, c.y - 198.6, 0);
      inner.add(mesh); isoMats.push(mat);
      if (geo.boundingBox.max.y < 100) moon = mesh;
    });
    const s = 3.3 / 397.22; inner.scale.set(s, -s, s);
    isoG.add(inner);
  }

  /* pulse rings (contact) */
  const pulses = [];
  const ringGeo = new THREE.BufferGeometry().setFromPoints(Array.from({ length: 129 }, (_, i) => new THREE.Vector3(Math.cos(i / 128 * Math.PI * 2), Math.sin(i / 128 * Math.PI * 2), 0)));
  for (let i = 0; i < 5; i++) { const l = new THREE.Line(ringGeo, lineMat(0)); l.visible = false; scene.add(l); pulses.push({ l, t: -9 }); }
  function pulse() { pulses.forEach((p, i) => { p.t = -i * 0.16; }); }

  /* ---------- orbits (manifesto) ---------- */
  const orbG = new THREE.Group(); scene.add(orbG);
  orbG.rotation.x = -1.12;
  const NORB = 28, SEG = 180, PHI_T = 0.32;
  const rnd = (() => { let s = 9; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  const orbits = [];
  for (let i = 0; i < NORB; i++) {
    const a = 1.1 + (i / (NORB - 1)) * 3.1 + rnd() * .12;
    const w0 = rnd() * Math.PI * 2;
    let w1 = PHI_T + Math.PI + (rnd() - .5) * .62;
    while (w1 - w0 > Math.PI) w1 -= Math.PI * 2; while (w1 - w0 < -Math.PI) w1 += Math.PI * 2;
    const pos = new Float32Array((SEG + 1) * 3);
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const base = .16 + rnd() * .46;
    const line = new THREE.Line(geo, lineMat(base)); line.frustumCulled = false; orbG.add(line);
    orbits.push({ a, e0: .03 + rnd() * .22, e1: .52 + rnd() * .2, w0, w1, inc: (rnd() - .5) * .16, node: rnd() * 6.28, ph: rnd() * 6.28, sp: .35 + rnd() * .3, pos, geo, line, base });
  }
  const bodyPos = new Float32Array(NORB * 3);
  const bodyGeo = new THREE.BufferGeometry(); bodyGeo.setAttribute('position', new THREE.BufferAttribute(bodyPos, 3));
  const bodies = new THREE.Points(bodyGeo, new THREE.PointsMaterial({ color: 0xECECEE, size: 3.2 * DPR, sizeAttenuation: false, transparent: true, depthWrite: false }));
  bodies.frustumCulled = false; orbG.add(bodies);
  const sunGeo = new THREE.BufferGeometry(); sunGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
  const sun = new THREE.Points(sunGeo, new THREE.PointsMaterial({ color: 0xECECEE, size: 5 * DPR, sizeAttenuation: false, transparent: true })); orbG.add(sun);
  // predicted mass marker
  const RT = 6.5, markP = new THREE.Vector3(Math.cos(PHI_T) * RT, Math.sin(PHI_T) * RT, 0);
  const mark = new THREE.Group(); mark.position.copy(markP); orbG.add(mark);
  const mk = lineMat(0);
  const c1 = new THREE.Line(ringGeo, mk); c1.scale.setScalar(.42); mark.add(c1);
  const c2 = new THREE.Line(ringGeo, mk); c2.scale.setScalar(.8); mark.add(c2);
  mark.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([[-1.3, 0], [-.55, 0], [.55, 0], [1.3, 0], [0, -1.3], [0, -.55], [0, .55], [0, 1.3]].map(([x, y]) => new THREE.Vector3(x, y, 0))), mk));
  const orbEl = (o, k, th, out, j) => {
    const e = lerp(o.e0, o.e1, k), w = lerp(o.w0, o.w1, k), a = o.a * (1 + .28 * k);
    const r = a * (1 - e * e) / (1 + e * Math.cos(th));
    out[j] = r * Math.cos(th + w); out[j + 1] = r * Math.sin(th + w); out[j + 2] = Math.sin(th + o.node) * o.inc * r;
  };
  function updateOrbits(k, t, op) {
    const ke = k * k * (3 - 2 * k);
    orbits.forEach((o, i) => {
      for (let j = 0; j <= SEG; j++) orbEl(o, ke, j / SEG * Math.PI * 2, o.pos, j * 3);
      o.geo.attributes.position.needsUpdate = true;
      o.line.material.opacity = o.base * op;
      orbEl(o, ke, o.ph + t * o.sp / Math.pow(o.a, 1.5), bodyPos, i * 3);
    });
    bodyGeo.attributes.position.needsUpdate = true;
    bodies.material.opacity = op; sun.material.opacity = op;
    mk.opacity = smooth(.5, .78, k) * op * (.65 + .35 * Math.sin(t * 5));
    c2.scale.setScalar(.8 + .25 * Math.sin(t * 2));
  }

  /* ---------- terraforming planet ---------- */
  const terG = new THREE.Group(); scene.add(terG); terG.visible = false;
  const states = [];
  // A · ARCH — extruded city blocks
  {
    const g = new THREE.Group();
    const coreM = thermal({ bias: -.1 }); g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), coreM));
    const N = coarse ? 620 : 1000;
    const box = new THREE.BoxGeometry(1, 1, 1); box.translate(0, 0, .5);
    const bm = thermal({ defines: { BLOCKS: '' } });
    const im = new THREE.InstancedMesh(box, bm, N); im.frustumCulled = false;
    const d = new THREE.Object3D(), up = new THREE.Vector3(0, 0, 1), p = new THREE.Vector3();
    for (let i = 0; i < N; i++) {
      const y = 1 - (i + .5) / N * 2, r = Math.sqrt(1 - y * y), th = i * 2.399963;
      p.set(Math.cos(th) * r, y, Math.sin(th) * r);
      const c = .5 + .5 * Math.sin(p.x * 3.1 + 1.3) * Math.sin(p.y * 2.7 - .4) * Math.sin(p.z * 3.4 + 2.);
      const h = .02 + Math.pow(c, 2.4) * .7 * (.35 + rnd() * .65);
      const w = .04 + rnd() * .045;
      d.position.copy(p).multiplyScalar(.995); d.quaternion.setFromUnitVectors(up, p); d.rotateZ(rnd() * 1.57);
      d.scale.set(w, w, h); d.updateMatrix(); im.setMatrixAt(i, d.matrix);
    }
    g.add(im); states.push({ g, mats: [coreM, bm], grow: bm });
  }
  // B · INDUSTRIAL — faceted object
  {
    const g = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(1.32, 1);
    const m = thermal({ flat: true }); g.add(new THREE.Mesh(geo, m));
    const e = lineMat(.9); const ed = new THREE.LineSegments(new THREE.EdgesGeometry(geo), e); ed.scale.setScalar(1.003); g.add(ed);
    states.push({ g, mats: [m], lines: [[e, .55]] });
  }
  // C · GRAPHIC — pattern + type
  let typeTex = null;
  {
    const g = new THREE.Group();
    const cv = document.createElement('canvas'); cv.width = 2048; cv.height = 1024;
    typeTex = new THREE.CanvasTexture(cv); typeTex.wrapS = typeTex.wrapT = THREE.RepeatWrapping; typeTex.anisotropy = 8;
    const m = thermal({ defines: { MAP: '' }, map: typeTex });
    g.add(new THREE.Mesh(new THREE.SphereGeometry(1.3, 96, 64), m));
    states.push({ g, mats: [m] });
  }
  function drawType() {
    const cv = typeTex.image, c = cv.getContext('2d'), W = cv.width, H = cv.height;
    c.fillStyle = '#000'; c.fillRect(0, 0, W, H); c.fillStyle = '#fff'; c.textBaseline = 'middle';
    const rows = 8, rh = H / rows;
    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      if (r % 4 === 1) { for (let x = 0; x < W; x += 32) c.fillRect(x, y + 8, 16, rh - 16); continue; }
      if (r % 4 === 3) { for (let x = 16; x < W; x += 48) { c.beginPath(); c.arc(x, y + rh / 2, 13 + 7 * Math.sin(x * .02), 0, 7); c.fill(); } continue; }
      try { c.fontStretch = 'extra-condensed'; } catch (e) { /* older browsers */ }
      c.font = `800 ${rh * 1.02}px Archivo, sans-serif`;
      const txt = 'WE DESIGN WORLDS. ';
      const tw = c.measureText(txt).width || 600; const n = Math.max(1, Math.round(W / tw)); const sx = W / (n * tw);
      c.save(); c.translate(r % 8 === 0 ? 0 : -W * .13, 0); c.scale(sx, 1);
      for (let k = -1; k <= n; k++) c.fillText(txt, k * tw, y + rh / 2 + rh * .04);
      c.restore();
    }
    typeTex.needsUpdate = true;
  }
  // D · WEB — wireframe + data nodes
  {
    const g = new THREE.Group();
    const m = thermal({ bias: -.12 }); g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.26, 3), m));
    const w = lineMat(.5); g.add(new THREE.LineSegments(new THREE.WireframeGeometry(new THREE.IcosahedronGeometry(1.34, 3)), w));
    const pm = new THREE.PointsMaterial({ color: 0xECECEE, size: 3.4 * DPR, sizeAttenuation: false, transparent: true, depthWrite: false });
    const ng = new THREE.IcosahedronGeometry(1.34, 1); g.add(new THREE.Points(ng, pm));
    const sat = lineMat(.35); const s1 = new THREE.Line(ringGeo, sat); s1.scale.setScalar(1.75); s1.rotation.x = 1.3; g.add(s1);
    states.push({ g, mats: [m], lines: [[w, .42], [pm, 1], [sat, .35]] });
  }
  // E · VR/AR — the camera enters the planet
  let gridS = null;
  {
    const g = new THREE.Group();
    const gm = new THREE.ShaderMaterial({ vertexShader: VERT, fragmentShader: GRID_FRAG, transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { ...U, uFade: { value: 1 }, uGrow: { value: 1 } } });
    gridS = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 40), gm); g.add(gridS);
    states.push({ g, mats: [gm] });
  }
  states.forEach(s => terG.add(s.g));
  function updateTer(tp, t, vis) {
    const f = tp * 5;
    states.forEach((s, k) => {
      let d = Math.abs(f - (k + .5));
      if ((k === 0 && f < .5) || (k === 4 && f > 4.5)) d = 0;
      const w = smooth(.64, .36, d) * vis;
      s.g.visible = w > .004;
      if (!s.g.visible) return;
      s.mats.forEach(m => { m.uniforms.uFade.value = w; });
      (s.lines || []).forEach(([m, o]) => { m.opacity = o * w; });
      if (s.grow) s.grow.uniforms.uGrow.value = smooth(.2, 1, w) * (.9 + .1 * Math.sin(t * .8));
      const sc = k === 4 ? 1 : .72 + .28 * w; s.g.scale.setScalar(sc);
    });
    const inside = smooth(4.22, 4.95, f);
    gridS.scale.setScalar(1.32 + inside * inside * 15);
    terG.rotation.y = t * .16 + tp * 5.2; terG.rotation.x = .32 + Math.sin(t * .2) * .06;
  }

  /* ---------- frame ---------- */
  let W = 1, H = 1, lensPx = 150;
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    renderer.setSize(W, H, false); cam.aspect = W / H; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
  }
  resize(); window.addEventListener('resize', resize);
  const v3 = new THREE.Vector3();
  const toScreen = (obj, local) => { v3.copy(local || obj.position); if (local) obj.localToWorld(v3); v3.project(cam); return { x: (v3.x * .5 + .5) * W, y: (-v3.y * .5 + .5) * H }; };

  const S = { iso: 1, hero: 1, con: 0, orb: 0, orbK: 0, ter: 0 };
  /* st: { t, px, py, lensR, heroP, manIn, manP, terIn, terP, conP, nx, ny } */
  function frame(st) {
    const t = st.t, wide = cam.aspect > 1.05;
    U.uTime.value = t; lensPx = st.lensR;
    U.uLens.value.set(st.px * DPR, (H - st.py) * DPR); U.uLensR.value = st.lensR * DPR;

    // isotype: hero ↔ contact
    const heroW = 1 - smooth(.12, .9, st.heroP), conW = smooth(.05, .85, st.conP);
    const isoW = Math.max(heroW, conW);
    S.iso = lerp(S.iso, isoW, .12);
    isoG.visible = S.iso > .01;
    if (isoG.visible) {
      const inCon = conW > heroW;
      const tx = wide ? (inCon ? 2.55 : 2.3) : 0, ty = wide ? (inCon ? 0 : .18) : (inCon ? 1.15 : 1.0);
      const base = wide ? 1 : (inCon ? .52 : .6);
      isoG.position.set(tx, ty + Math.sin(t * .6) * .06 + st.heroP * 1.4 * (inCon ? 0 : 1), -st.heroP * 3 * (inCon ? 0 : 1));
      isoG.scale.setScalar(base * (.6 + .4 * S.iso));
      isoG.rotation.y = Math.sin(t * .32) * .42 + st.nx * .4 + st.heroP * 1.6 * (inCon ? 0 : 1);
      isoG.rotation.x = Math.sin(t * .23) * .12 + st.ny * .18;
      isoMats.forEach(m => { m.uniforms.uFade.value = S.iso; });
      if (moon) { moon.rotation.y = t * 1.1; moon.rotation.x = Math.sin(t * .7) * .4; }
    }
    U.uReveal.value = lerp(U.uReveal.value, smooth(.55, 1, st.conP), .08);

    // pulses
    pulses.forEach(p => {
      if (p.t < -5) { p.l.visible = false; return; }
      p.t += 1 / 60 * .55;
      if (p.t < 0) return; if (p.t > 1) { p.t = -9; p.l.visible = false; return; }
      p.l.visible = true; p.l.position.copy(isoG.position); p.l.scale.setScalar(.6 + p.t * 13); p.l.material.opacity = (1 - p.t) * .9;
    });

    // orbits
    const orbT = st.manIn ? 1 : (conW > .2 ? .3 * conW : 0);
    S.orb = lerp(S.orb, orbT, .08); S.orbK = st.manIn ? st.manP : (st.manP > .5 ? 1 : 0);
    orbG.visible = S.orb > .01;
    if (orbG.visible) {
      const k = smooth(.04, .86, S.orbK);
      const sc = wide ? .44 : .27;
      if (st.manIn) { orbG.position.set(wide ? 1.55 : 0, wide ? .35 : 1.0, 0); orbG.scale.setScalar(sc * (1.1 - .12 * st.manP)); }
      else { orbG.position.copy(isoG.position); orbG.scale.setScalar(sc * .9); }
      orbG.rotation.z = t * .02 + st.manP * .35;
      updateOrbits(k, t, S.orb);
    }

    // terraforming
    S.ter = lerp(S.ter, st.terIn ? 1 : 0, .1);
    terG.visible = S.ter > .01;
    if (terG.visible) {
      terG.position.set(wide ? 1.75 : 0, wide ? .1 : .12, 0);
      terG.scale.setScalar((wide ? 1.12 : .74) * (.8 + .2 * S.ter));
      updateTer(st.terP, t, S.ter);
    }
    renderer.render(scene, cam);
  }

  return {
    loadIso, drawType, frame, pulse, resize,
    isoScreen: () => toScreen(isoG),
    terScreen: () => toScreen(terG),
    markScreen: () => toScreen(orbG, markP),
    get orbVisible() { return orbG.visible; },
  };
}
