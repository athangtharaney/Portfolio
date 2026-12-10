// Landing: name rendered as a drifting particle smoke; the cursor stirs and lights it
// (serotonin.co-style: near-invisible at rest, exclusion-blended over the page).
// Touch has its own vocabulary: a wider thumb wake, tap = shockwave ring, press-and-hold = a
// glowing vortex under the thumb, and a phantom finger that drifts through the name while idle.
import * as THREE from 'three';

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

    vA = (0.025 + 0.05 * aSeed.z) * uReveal + min(glow, 1.0) * 0.35;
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

// Sample the name from a 2D canvas into particle home positions (screen px).
function sampleText(lines, w, h, count, cy = 0.5, clearTop = 0, clearBottom = h) {
  const cv = document.createElement('canvas');
  cv.width = w; cv.height = h;
  const g = cv.getContext('2d');
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = '400 100px Anton, Impact, sans-serif';
  const longest = Math.max(...lines.map((l) => g.measureText(l).width));
  let size = Math.min((w * 0.72) / longest * 100, (h * 0.5) / lines.length);
  // keep the name between the intro block and the project list: shrink it to the free band if needed,
  // then push it down just far enough that the intro doesn't sit on top of it
  // In a short window (or a landscape phone) the intro and the list leave little or no gap; fitting the name
  // into that pushed it off the top of the screen. Then it just sits behind the text instead.
  const band = clearBottom - clearTop;
  const fits = band >= Math.max(90, h * 0.22);
  if (fits) size = Math.min(size, band * 0.85 / lines.length);
  const half = (size * lines.length * 1.02) / 2;
  if (fits && clearTop) cy = Math.min(Math.max(cy, (clearTop + half) / h), (clearBottom - half) / h);
  cy = Math.min(Math.max(cy, half / h), 1 - half / h); // never past the screen's edges
  g.font = `400 ${size}px Anton, Impact, sans-serif`;
  lines.forEach((s, i) => g.fillText(s, w / 2, h * cy + (i - (lines.length - 1) / 2) * size * 1.02));
  const data = g.getImageData(0, 0, w, h).data;
  const hits = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) if (data[(y * w + x) * 4] > 128) hits.push(x, y);
  const out = new Float32Array(count * 2);
  const dust = Math.floor(count * 0.2);
  for (let i = 0; i < count; i++) {
    if (i < count - dust && hits.length) {
      const k = (Math.random() * (hits.length / 2)) | 0;
      out[i * 2] = hits[k * 2] + Math.random() * 2;
      out[i * 2 + 1] = hits[k * 2 + 1] + Math.random() * 2;
    } else {
      out[i * 2] = Math.random() * w;
      out[i * 2 + 1] = Math.random() * h;
    }
  }
  return { homes: out, dust, cy };
}

export async function createLanding(canvas, { onTap } = {}) {
  await document.fonts.load('400 100px Anton').catch(() => {});
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(dpr);
  const scene = new THREE.Scene();
  const camera = new THREE.Camera();
  const mobile = matchMedia('(pointer: coarse)').matches;
  const COUNT = mobile ? 50000 : 110000;
  // vertical centre of the name: portrait phones lift it above the thumb-zone list; elsewhere it sits a touch
  // low so the intro block above it stays clear
  const NAME_Y = () => (mobile && innerHeight > innerWidth ? 0.4 : 0.56);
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
  scene.add(points);

  function build() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    uniforms.uRes.value.set(w, h);
    // portrait touch screens: lift the name clear of the thumb-zone project list
    // on desktop the name must clear the intro text above it and the project list below it
    const intro = document.querySelector('.intro')?.getBoundingClientRect();
    const index = document.querySelector('.index')?.getBoundingClientRect();
    const portrait = mobile && h > w;
    const { homes, dust, cy } = sampleText(['ATHANG'], w, h, COUNT, NAME_Y(),
      portrait || !intro ? 0 : intro.bottom + 24, portrait || !index ? h : index.top - 24);
    nameY = cy;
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
  let head = 0, last = null;
  function wake(x, y, boost = 1) {
    if (last && Math.hypot(x - last.x, y - last.y) < 16) return;
    const speed = last ? Math.min(Math.hypot(x - last.x, y - last.y) / 60, 1) : 0.5;
    last = { x, y };
    trail[head].set(x, y, Math.min(1, (0.35 + speed * 0.65) * boost), 0);
    head = (head + 1) % TRAIL;
  }

  // touch: thumb-sized wake, tap rings, hold vortex
  let rip = 0, touch = null, lastTouch = -1e9;
  const onDown = (e) => {
    if (e.pointerType !== 'touch' || !e.isPrimary) return;
    touch = { x: e.clientX, y: e.clientY, x0: e.clientX, y0: e.clientY, t0: performance.now(), moved: 0 };
    last = null;
    uniforms.uReach.value = 1.35;
  };
  const onMove = (e) => {
    if (e.pointerType !== 'touch') { wake(e.clientX, e.clientY); return; }
    if (!touch || !e.isPrimary) return;
    touch.moved = Math.max(touch.moved, Math.hypot(e.clientX - touch.x0, e.clientY - touch.y0));
    touch.x = e.clientX; touch.y = e.clientY;
    wake(e.clientX, e.clientY, 1.1);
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

  // phantom finger: with no hover to discover the name, touch screens get a slow idle sweep through it
  let ghostT = 0;
  function ghost(dt) {
    if (!mobile || touch || performance.now() - lastTouch < 2500) return;
    ghostT += dt;
    const w = innerWidth, h = innerHeight;
    const x = w * (0.5 + 0.36 * Math.sin(ghostT * 0.25));
    const y = h * (nameY + 0.07 * Math.sin(ghostT * 0.6));
    if (!last || Math.hypot(x - last.x, y - last.y) >= 16) {
      last = { x, y };
      trail[head].set(x, y, 0.22, 0);
      head = (head + 1) % TRAIL;
    }
  }

  const clock = new THREE.Clock();
  let running = true, raf;
  function frame() {
    if (!running) return;
    const dt = Math.min(clock.getDelta(), 0.05);
    uniforms.uTime.value += dt;
    // wall-clock based so a throttled tab still finishes the intro; ease-out cubic
    const r = Math.min(1, clock.elapsedTime / 2.2);
    uniforms.uReveal.value = 1 - Math.pow(1 - r, 3);
    for (const p of trail) p.z *= Math.pow(0.25, dt); // ~0.5s half-life wake
    // hold builds only once the thumb stays put for a beat, so taps and drags don't trigger it
    const holding = touch && touch.moved < 24 && performance.now() - touch.t0 > 220;
    if (touch) hold.set(touch.x, touch.y, hold.z, 0);
    hold.z += ((holding ? 1 : 0) - hold.z) * (1 - Math.exp(-dt * (holding ? 2.5 : 5)));
    if (!touch) uniforms.uReach.value += (1 - uniforms.uReach.value) * (1 - Math.exp(-dt * 2));
    ghost(dt);
    renderer.render(scene, camera);
    raf = requestAnimationFrame(frame);
  }
  frame();

  return {
    ripple,
    idleFor: () => (touch ? 0 : performance.now() - lastTouch),
    nameCenter: () => ({ x: innerWidth / 2, y: innerHeight * nameY }),
    dispose() {
      running = false; cancelAnimationFrame(raf);
      removeEventListener('pointerdown', onDown); removeEventListener('pointermove', onMove);
      removeEventListener('pointerup', onUp); removeEventListener('pointercancel', onUp);
      geo.dispose(); mat.dispose(); renderer.dispose();
    },
  };
}
