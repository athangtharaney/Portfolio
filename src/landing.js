// Landing: ATHANG in big solid letters, each one a window onto a project. The cursor (or a finger, or a slow
// idle sweep when nobody is touching it) rubs the white away in a grainy edge and shows the designs behind it.
// Fine dust drifts around the name and is stirred by the same movement; tap = a ring that opens the letters.
import * as THREE from 'three';
import { LETTERS, NAME_W, NAME_H } from './nameShape.js';

// one project per letter, in the order of the project list. at = the point of the design to keep in view.
export const COVER = [
  { id: 'blytz', imgs: [{ src: 'media/blytz/Lamine-Yamal-dropped-a-TikTok-of-the-Ballon-d-Or', at: [0.48, 0.3] }, { src: 'media/blytz/Best-of-2026-Yung-DSA', at: [0.5, 0.35] }] },
  { id: 'vaani', imgs: [{ src: 'media/vaani/GuloriPotliDesign26-V1-AT-17Jul26', at: [0.5, 0.5] }, { src: 'media/vaani/Gulori-Honey-Vanilla-1-4', at: [0.5, 0.5] }] },
  { id: 'allaboutfpl', imgs: [{ src: 'media/allaboutfpl/TEMPLATE-1-new-FPL-3', at: [0.5, 0.4] }, { src: 'media/allaboutfpl/TEMPLATE80-5', at: [0.5, 0.5] }] },
  { id: 'np', imgs: [{ src: 'media/np/MIX1', at: [0.5, 0.5] }, { src: 'media/np/MIXDAY1', at: [0.5, 0.5] }] },
  { id: 'personal', imgs: [{ src: 'media/personal/music/a14a5205-3754-4269-8806-55294a7b79a2-rw-1200', at: [0.5, 0.5] }, { src: 'media/personal/sports/38f4dfec-5a86-4dd1-9158-8d3a06db0852-rw-1200', at: [0.35, 0.5] }] },
  { id: 'fanverse', imgs: [{ src: 'media/fanverse/12-SUPPORTERS-CLUBS-1-STAGE-THE-FANVERSE-CHAMPIO', at: [0.5, 0.5] }, { src: 'media/fanverse/Madrid-Pen-a-Thank-you-for-being-a-part-of-the-F', at: [0.5, 0.6] }] },
];

const TRAIL = 24; // cursor history points that leave a lingering wake
const RIPPLES = 4; // concurrent tap shockwaves

const vert = /* glsl */ `
  uniform float uTime, uDpr, uReveal, uReach;
  uniform vec2 uRes;
  uniform vec4 uTrail[${TRAIL}]; // xy = px position, z = strength, w = unused
  uniform vec4 uRipple[${RIPPLES}]; // xy = px origin, z = start time, w = strength
  uniform vec4 uHold; // xy = px thumb position, z = strength (eases in while pressed)
  attribute vec2 aHome;
  attribute vec4 aSeed;
  varying float vA;

  // simplex 3D (Ashima / Ian McEwan)
  vec4 permute(vec4 x){ return mod(((x*34.0)+1.0)*x, 289.0); }
  vec4 taylorInvSqrt(vec4 r){ return 1.79284291400159 - 0.85373472095314 * r; }
  float snoise(vec3 v){
    const vec2 C = vec2(1.0/6.0, 1.0/3.0);
    const vec4 D = vec4(0.0, 0.5, 1.0, 2.0);
    vec3 i = floor(v + dot(v, C.yyy));
    vec3 x0 = v - i + dot(i, C.xxx);
    vec3 g = step(x0.yzx, x0.xyz);
    vec3 l = 1.0 - g;
    vec3 i1 = min(g.xyz, l.zxy);
    vec3 i2 = max(g.xyz, l.zxy);
    vec3 x1 = x0 - i1 + C.xxx;
    vec3 x2 = x0 - i2 + C.yyy;
    vec3 x3 = x0 - D.yyy;
    i = mod(i, 289.0);
    vec4 p = permute(permute(permute(i.z + vec4(0.0, i1.z, i2.z, 1.0))
      + i.y + vec4(0.0, i1.y, i2.y, 1.0)) + i.x + vec4(0.0, i1.x, i2.x, 1.0));
    float n_ = 1.0/7.0;
    vec3 ns = n_ * D.wyz - D.xzx;
    vec4 j = p - 49.0 * floor(p * ns.z * ns.z);
    vec4 x_ = floor(j * ns.z);
    vec4 y_ = floor(j - 7.0 * x_);
    vec4 x = x_ * ns.x + ns.yyyy;
    vec4 y = y_ * ns.x + ns.yyyy;
    vec4 h = 1.0 - abs(x) - abs(y);
    vec4 b0 = vec4(x.xy, y.xy);
    vec4 b1 = vec4(x.zw, y.zw);
    vec4 s0 = floor(b0)*2.0 + 1.0;
    vec4 s1 = floor(b1)*2.0 + 1.0;
    vec4 sh = -step(h, vec4(0.0));
    vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy;
    vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww;
    vec3 p0 = vec3(a0.xy, h.x);
    vec3 p1 = vec3(a0.zw, h.y);
    vec3 p2 = vec3(a1.xy, h.z);
    vec3 p3 = vec3(a1.zw, h.w);
    vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2,p2), dot(p3,p3)));
    p0 *= norm.x; p1 *= norm.y; p2 *= norm.z; p3 *= norm.w;
    vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
    m = m * m;
    return 42.0 * dot(m*m, vec4(dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3)));
  }
  // 2D curl of a noise potential: divergence-free, reads as smoke
  vec2 curl(vec2 p, float t){
    float e = 0.01;
    float n1 = snoise(vec3(p.x, p.y + e, t)), n2 = snoise(vec3(p.x, p.y - e, t));
    float n3 = snoise(vec3(p.x + e, p.y, t)), n4 = snoise(vec3(p.x - e, p.y, t));
    return vec2(n1 - n2, -(n3 - n4)) / (2.0 * e);
  }

  void main(){
    float t = uTime * 0.06 + aSeed.x * 0.4;
    float scale = 1.0 / 420.0;
    // two octaves of drift; dust (aSeed.w > .8) drifts further than the name
    float amp = mix(2.2, 26.0, step(0.8, aSeed.w)) * (0.6 + aSeed.y);
    vec2 p = aHome;
    p += curl(p * scale, t) * amp;
    p += curl(p * scale * 3.1 + 7.0, t * 1.7) * amp * 0.35;
    // intro: particles condense from a wide scatter
    p = mix(aHome + (aSeed.zw - 0.5) * uRes * 1.6, p, uReveal);

    float glow = 0.0;
    for (int i = 0; i < ${TRAIL}; i++) {
      vec4 tr = uTrail[i];
      if (tr.z < 0.001) continue;
      vec2 d = p - tr.xy;
      float r = (70.0 + 40.0 * tr.z) * uReach;
      float f = exp(-dot(d, d) / (r * r)) * tr.z;
      vec2 n = d / (length(d) + 1.0);
      p += (n * 14.0 + vec2(-n.y, n.x) * 26.0 * (aSeed.y - 0.5)) * f; // push + swirl
      glow += f;
    }

    // tap shockwave: a ring racing outward that shoves and lights what it crosses
    for (int i = 0; i < ${RIPPLES}; i++) {
      vec4 rp = uRipple[i];
      float age = uTime - rp.z;
      if (rp.w < 0.001 || age < 0.0 || age > 2.0) continue;
      vec2 d = p - rp.xy;
      float dist = length(d);
      float ring = age * 760.0;
      float f = exp(-pow((dist - ring) / 46.0, 2.0)) * rp.w * exp(-age * 1.7);
      p += d / (dist + 1.0) * 34.0 * f;
      glow += f * 1.3;
    }

    // press and hold: particles spiral around the thumb and brighten
    if (uHold.z > 0.001) {
      vec2 d = p - uHold.xy;
      float dist = length(d);
      float f = exp(-dist * dist / 22000.0) * uHold.z;
      vec2 n = d / (dist + 1.0);
      float spin = uTime * (1.4 + aSeed.y) + aSeed.x * 6.283;
      p += vec2(-n.y, n.x) * 38.0 * f - n * 18.0 * f + vec2(cos(spin), sin(spin)) * 6.0 * f;
      glow += f * 1.1;
    }

    vA = (0.025 + 0.05 * aSeed.z) * uReveal + min(glow, 1.0) * 0.12;
    vec2 ndc = (p / uRes) * 2.0 - 1.0;
    gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
    gl_PointSize = (1.0 + aSeed.y * 0.8 + min(glow, 1.0) * 0.8) * uDpr;
  }
`;

const frag = /* glsl */ `
  varying float vA;
  void main(){
    vec2 c = gl_PointCoord - 0.5;
    float a = smoothstep(0.5, 0.1, length(c)) * vA;
    gl_FragColor = vec4(vec3(1.0), a);
  }
`;

const letterVert = /* glsl */ `
  uniform vec2 uRes, uOrigin, uBoxMin, uBoxSize;
  uniform float uK;
  varying vec2 vP, vUv;
  void main(){
    vP = uOrigin + position.xy * uK;
    vUv = (position.xy - uBoxMin) / uBoxSize;
    vec2 ndc = (vP / uRes) * 2.0 - 1.0;
    gl_Position = vec4(ndc.x, -ndc.y, 0.0, 1.0);
  }
`;
const letterFrag = /* glsl */ `
  uniform float uTime, uReveal, uK, uRadius, uFocus, uMix;
  uniform vec2 uBoxSize, uPointer;
  uniform vec4 uTrail[${TRAIL}], uRipple[${RIPPLES}], uHead;
  uniform sampler2D uMapA, uMapB;
  uniform vec4 uFitA, uFitB; // x = image aspect (0 until loaded), yz = point of the design to keep in view
  varying vec2 vP, vUv;

  float hash(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float noise(vec2 p){
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
  }
  // fill the letter's box with the design (like background-size: cover), leaning a little with the cursor
  vec3 design(sampler2D map, vec4 fit){
    float box = uBoxSize.x / uBoxSize.y;
    vec2 span = (box < fit.x ? vec2(box / fit.x, 1.0) : vec2(1.0, fit.x / box)) / 1.06;
    vec2 at = clamp(fit.yz + uPointer * 0.025, span * 0.5, 1.0 - span * 0.5);
    vec2 uv = at + (vUv - 0.5) * span;
    return texture2D(map, vec2(uv.x, 1.0 - uv.y)).rgb;
  }

  void main(){
    float grain = hash(floor(vP / 1.25));
    // letters gather out of dust as the page opens
    if (grain > smoothstep(0.35, 0.95, uReveal) * 1.01) discard;

    vec2 wob = vec2(noise(vP * 0.014 + uTime * 0.25), noise(vP * 0.014 + 40.0 - uTime * 0.25)) - 0.5;
    vec2 p = vP + wob * uRadius * 0.9;
    float r2 = uRadius * uRadius;
    vec2 hd = p - uHead.xy;
    float open = exp(-dot(hd, hd) / (r2 * 1.3)) * uHead.z * 1.25;
    for (int i = 0; i < ${TRAIL}; i++) {
      vec2 d = p - uTrail[i].xy;
      open = max(open, exp(-dot(d, d) / r2) * uTrail[i].z * 1.25);
    }
    for (int i = 0; i < ${RIPPLES}; i++) {
      float age = uTime - uRipple[i].z;
      if (uRipple[i].w < 0.5 || age < 0.0 || age > 3.0) continue;
      float inside = smoothstep(-20.0, 90.0, age * 760.0 - length(p - uRipple[i].xy));
      open = max(open, inside * uRipple[i].w * (1.0 - smoothstep(0.7, 2.6, age)));
    }
    // hovering a project in the list opens its whole letter, bottom to top
    open = max(open, smoothstep(0.0, 0.3, uFocus * 1.5 - (1.0 - vUv.y) - wob.x * 0.3));

    vec3 col = vec3(0.925);
    if (uFitA.x > 0.0 && open > mix(0.2, 0.52, grain)) {
      col = design(uMapA, uFitA);
      if (uFitB.x > 0.0) col = mix(col, design(uMapB, uFitB), uMix);
    }
    gl_FragColor = vec4(col, 1.0);
  }
`;

// The six letters as real geometry, in font units (y down)
function letterGeometries() {
  return LETTERS.map((contours) => {
    const pts = contours.map((c) => { const o = []; for (let i = 0; i < c.length; i += 2) o.push(new THREE.Vector2(c[i], c[i + 1])); return o; });
    pts.sort((a, b) => Math.abs(THREE.ShapeUtils.area(b)) - Math.abs(THREE.ShapeUtils.area(a))); // outline first, then the hole
    const shape = new THREE.Shape(pts[0]);
    shape.holes = pts.slice(1).map((h) => new THREE.Path(h));
    const g = new THREE.ShapeGeometry(shape);
    g.computeBoundingBox();
    return g;
  });
}

// Particle homes (screen px): most sit on the letters, area-weighted, the rest is ambient dust
function sampleName(geos, w, h, count, { k, x, y }) {
  const tris = [];
  let total = 0;
  for (const g of geos) {
    const p = g.attributes.position, ix = g.index;
    for (let i = 0; i < ix.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((n) => [p.getX(ix.getX(i + n)), p.getY(ix.getX(i + n))]);
      total += Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
      tris.push({ a, b, c, upTo: total });
    }
  }
  const out = new Float32Array(count * 2);
  const dust = Math.floor(count * 0.25), inName = count - dust;
  let t = 0;
  for (let i = 0; i < count; i++) {
    if (i < inName) {
      const at = ((i + 0.5) / inName) * total;
      while (tris[t].upTo < at) t++;
      const { a, b, c } = tris[t];
      let u = Math.random(), v = Math.random();
      if (u + v > 1) { u = 1 - u; v = 1 - v; }
      out[i * 2] = x + k * (a[0] + u * (b[0] - a[0]) + v * (c[0] - a[0]));
      out[i * 2 + 1] = y + k * (a[1] + u * (b[1] - a[1]) + v * (c[1] - a[1]));
    } else {
      out[i * 2] = Math.random() * w;
      out[i * 2 + 1] = Math.random() * h;
    }
  }
  return { homes: out, dust };
}

// Where the name goes: as large as fits between the intro and the project list. In a short window (or a
// landscape phone) there is no room between them, so it sits behind the text in the middle instead.
function placeName(w, h, narrow, prefer, top, bottom) {
  const band = bottom - top, fits = band >= Math.max(90, h * 0.2);
  const k = Math.min((w * (narrow ? 0.92 : 0.84)) / NAME_W, (fits ? band * 0.94 : h * 0.5) / NAME_H);
  const half = (NAME_H * k) / 2;
  let cy = h * prefer;
  if (fits) cy = Math.min(Math.max(cy, top + half), bottom - half);
  cy = Math.min(Math.max(cy, half), h - half);
  return { k, x: (w - NAME_W * k) / 2, y: cy - half, cy, height: NAME_H * k };
}

export async function createLanding(canvas, { onTap, url = (path) => path } = {}) {
  await document.fonts.ready; // the intro's final height decides where the name goes
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const mobile = matchMedia('(pointer: coarse)').matches;
  const COUNT = mobile ? 24000 : 60000;
  // vertical centre of the name: portrait phones lift it above the thumb-zone list; elsewhere it sits a touch
  // low so the intro block above it stays clear
  const NAME_Y = () => (mobile && innerHeight > innerWidth ? 0.42 : 0.55);
  let nameY = NAME_Y(); // actual centre after fitting around the intro (set in build)

  const trail = Array.from({ length: TRAIL }, () => new THREE.Vector4());
  const ripples = Array.from({ length: RIPPLES }, () => new THREE.Vector4());
  const hold = new THREE.Vector4();
  const uniforms = {
    uTime: { value: 0 }, uDpr: { value: dpr }, uReveal: { value: 0 }, uReach: { value: 1 },
    uRes: { value: new THREE.Vector2() }, uTrail: { value: trail }, uRipple: { value: ripples }, uHold: { value: hold },
  };
  const geo = new THREE.BufferGeometry();
  const mat = new THREE.ShaderMaterial({
    vertexShader: vert, fragmentShader: frag, uniforms,
    transparent: true, depthTest: false, blending: THREE.AdditiveBlending,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  points.visible = !calm;
  points.renderOrder = 1;
  scene.add(points);

  // --- the letters ---
  const head = new THREE.Vector4(); // the live cursor: xy = px, z = how open it is
  const pointer = new THREE.Vector2();
  const shared = { ...uniforms, uHead: { value: head }, uPointer: { value: pointer }, uRadius: { value: 120 }, uK: { value: 1 }, uOrigin: { value: new THREE.Vector2() } };
  const geos = letterGeometries();
  const texLoader = new THREE.TextureLoader();
  const load = (img, map, fit, u) => texLoader.loadAsync(url(`${img.src}${mobile ? '.thumb' : ''}.webp`)).then((t) => {
    t.colorSpace = THREE.NoColorSpace; // shown exactly as exported
    t.anisotropy = 4;
    u[map].value = t;
    u[fit].value.set(t.image.width / t.image.height, img.at[0], img.at[1], 0);
  }).catch(() => {});
  const letters = geos.map((g, i) => {
    const b = g.boundingBox;
    const u = { ...shared, uFocus: { value: 0 }, uMix: { value: 0 }, uMapA: { value: null }, uMapB: { value: null },
      uFitA: { value: new THREE.Vector4() }, uFitB: { value: new THREE.Vector4() },
      uBoxMin: { value: new THREE.Vector2(b.min.x, b.min.y) }, uBoxSize: { value: new THREE.Vector2(b.max.x - b.min.x, b.max.y - b.min.y) } };
    const mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({ vertexShader: letterVert, fragmentShader: letterFrag, uniforms: u, depthTest: false, side: THREE.DoubleSide }));
    mesh.frustumCulled = false;
    scene.add(mesh);
    return { mesh, u, focus: 0 };
  });
  // first designs right away, the second set once those are in
  Promise.all(letters.map((l, i) => load(COVER[i].imgs[0], 'uMapA', 'uFitA', l.u)))
    .then(() => letters.forEach((l, i) => load(COVER[i].imgs[1], 'uMapB', 'uFitB', l.u)));

  let nameW = 0;
  function build() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    uniforms.uRes.value.set(w, h);
    // the name must clear the intro text above it and the project list below it
    const intro = document.querySelector('.intro')?.getBoundingClientRect();
    const index = document.querySelector('.index')?.getBoundingClientRect();
    const place = placeName(w, h, w < 760, NAME_Y(), intro ? intro.bottom + 24 : 0, index ? index.top - 24 : h);
    shared.uK.value = place.k;
    shared.uOrigin.value.set(place.x, place.y);
    shared.uRadius.value = THREE.MathUtils.clamp(place.height * 0.5, 44, 170);
    nameW = NAME_W * place.k;
    const { homes, dust } = sampleName(geos, w, h, COUNT, place);
    nameY = place.cy / h;
    const seeds = new Float32Array(COUNT * 4);
    for (let i = 0; i < COUNT; i++) {
      seeds[i * 4] = Math.random(); seeds[i * 4 + 1] = Math.random(); seeds[i * 4 + 2] = Math.random();
      // w > .8 marks ambient dust (see shader); the rest belong to the letters
      seeds[i * 4 + 3] = i >= COUNT - dust ? 0.8 + Math.random() * 0.2 : Math.random() * 0.79;
    }
    geo.setAttribute('aHome', new THREE.BufferAttribute(homes, 2));
    geo.setAttribute('aSeed', new THREE.BufferAttribute(seeds, 4));
    geo.setDrawRange(0, COUNT);
  }
  build();
  let rt;
  addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(build, 150); });

  // cursor wake: push a new point every ~16px of travel, older points fade
  let slot = 0, last = null;
  function wake(x, y, boost = 1) {
    if (last && Math.hypot(x - last.x, y - last.y) < 16) return;
    const speed = last ? Math.min(Math.hypot(x - last.x, y - last.y) / 60, 1) : 0.5;
    last = { x, y };
    trail[slot].set(x, y, Math.min(1, (0.35 + speed * 0.65) * boost), 0);
    slot = (slot + 1) % TRAIL;
  }

  let lastMove = -1e9, aimX = 0, aimY = 0;
  function aim(x, y) { aimX = x; aimY = y; lastMove = performance.now(); }

  // touch: thumb-sized wake, tap rings, hold vortex
  let rip = 0, touch = null, lastTouch = -1e9;
  const onDown = (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    touch = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0 };
    last = null;
    uniforms.uReach.value = 1.35;
  };
  const onMove = (e) => {
    if (e.pointerType !== 'touch') { wake(e.clientX, e.clientY); aim(e.clientX, e.clientY); return; }
    if (!touch || !e.isPrimary) return;
    touch.moved = Math.max(touch.moved, Math.hypot(e.clientX - touch.x0, e.clientY - touch.y0));
    touch.x = e.clientX; touch.y = e.clientY;
    wake(e.clientX, e.clientY, 1.1);
    aim(e.clientX, e.clientY);
  };
  const onUp = (e) => {
    if (!touch || !e.isPrimary) return;
    if (touch.moved < 12 && performance.now() - touch.t0 < 350) {
      ripple(touch.x, touch.y, 1);
      navigator.vibrate?.(8);
      onTap?.(touch.x, touch.y);
    }
    touch = null;
    lastTouch = performance.now();
  };
  addEventListener('pointerdown', onDown);
  addEventListener('pointermove', onMove);
  addEventListener('pointerup', onUp);
  addEventListener('pointercancel', onUp);

  function ripple(x, y, s) {
    ripples[rip].set(x, y, uniforms.uTime.value, s);
    rip = (rip + 1) % RIPPLES;
  }

  // Nobody touching it: a slow sweep through the name keeps showing the work. The cursor (or a finger) takes over.
  let sweepT = 0;
  function steer(dt) {
    const idle = !touch && performance.now() - lastMove > (mobile ? 1600 : 2200);
    let x = aimX, y = aimY, open = 1;
    if (idle) {
      if (calm) open = 0;
      else {
        sweepT += dt;
        x = innerWidth / 2 - Math.cos(sweepT * 0.42) * nameW * 0.47;
        y = innerHeight * nameY + Math.sin(sweepT * 1.1) * uniformsH() * 0.22;
        open = 0.95;
      }
    }
    if (uniforms.uReveal.value < 0.97) open = 0;
    const ease = 1 - Math.exp(-dt * (idle ? 2.2 : 14));
    if (head.z < 0.02) head.set(x, y, head.z, 0); // appear where it is needed, don't fly in
    head.x += (x - head.x) * ease; head.y += (y - head.y) * ease;
    head.z += (open - head.z) * (1 - Math.exp(-dt * 3));
    pointer.x += ((head.x / innerWidth) * 2 - 1 - pointer.x) * (1 - Math.exp(-dt * 3));
    pointer.y += ((head.y / innerHeight) * 2 - 1 - pointer.y) * (1 - Math.exp(-dt * 3));
  }
  const uniformsH = () => NAME_H * shared.uK.value;

  const clock = new THREE.Clock();
  let running = true, raf;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;
    // wall-clock based so a throttled tab still finishes the intro; ease-out cubic
    const r = calm ? 1 : Math.min(1, clock.elapsedTime / 2.2);
    uniforms.uReveal.value = 1 - Math.pow(1 - r, 3);
    for (const p of trail) p.z *= Math.pow(0.3, dt); // ~0.6s half-life wake
    // hold builds only once the thumb stays put for a beat, so taps and drags don't trigger it
    const holding = touch && touch.moved < 24 && performance.now() - touch.t0 > 220;
    if (touch) hold.set(touch.x, touch.y, hold.z, 0);
    hold.z += ((holding ? 1 : 0) - hold.z) * (1 - Math.exp(-dt * (holding ? 2.5 : 5)));
    if (!touch) uniforms.uReach.value += (1 - uniforms.uReach.value) * (1 - Math.exp(-dt * 2));
    steer(dt);
    letters.forEach((l, i) => {
      l.u.uFocus.value += (l.focus - l.u.uFocus.value) * (1 - Math.exp(-dt * 4.5));
      // the two designs behind each letter take turns, one letter at a time
      const turn = Math.floor((clock.elapsedTime + i * 1.4) / 8.4) % 2;
      if (!l.focus) l.u.uMix.value += (turn - l.u.uMix.value) * (1 - Math.exp(-dt * 5));
    });
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame();

  return {
    ripple,
    // open one project's letter (hovering it in the list); null closes them all
    focus(id) { letters.forEach((l, i) => { l.focus = COVER[i].id === id ? 1 : 0; }); },
    idleFor: () => (touch ? 0 : performance.now() - lastTouch),
    nameCenter: () => ({ x: innerWidth / 2, y: innerHeight * nameY }),
    dispose() {
      running = false; cancelAnimationFrame(raf);
      removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
      geo.dispose(); mat.dispose();
      for (const { mesh, u } of letters) { mesh.geometry.dispose(); mesh.material.dispose(); u.uMapA.value?.dispose(); u.uMapB.value?.dispose(); }
      renderer.dispose();
    },
  };
}
