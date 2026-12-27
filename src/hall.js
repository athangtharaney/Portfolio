// The gallery hall: Blender geometry (public/models/hall.glb) re-drawn as white edge lines
// + point clouds (after the reference), walked by scroll, with 5 clickable project screens.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshSurfaceSampler } from 'three/examples/jsm/math/MeshSurfaceSampler.js';
import { Reflector } from 'three/examples/jsm/objects/Reflector.js';
import { EffectComposer, RenderPass, EffectPass, BloomEffect, VignetteEffect, NoiseEffect,
  BlendFunction } from 'postprocessing';

export const PROJECTS = [
  // color: screen border + frame lines; fill: trim the logo to its artwork and fit it to this share of the screen
  { id: 'blytz', title: 'BLYTZ', logo: 'projects/logos/blytz.jpg', color: '#00f582', fill: 0.74 },
  { id: 'vaani', title: 'VAANI', logo: 'projects/logos/vaani.png', color: '#ec522c' },
  { id: 'allaboutfpl', title: 'ALLABOUTFPL', logo: 'projects/logos/allaboutfpl.jpg', color: '#00ff97', fill: 0.86 },
  { id: 'np', title: 'NATIONAL PERMIT', logo: 'projects/logos/np-logo-whatsapp.jpg', color: '#ffffff' },
  { id: 'personal', title: 'PERSONAL', color: '#ffffff' },
  { id: 'fanverse', title: 'FANVERSE', logo: 'projects/logos/fanverse.png', color: '#3d3dff', fill: 0.86 },
];

// points per m² of surface, and line opacity, per Blender object
const LOOK = {
  Floor: { density: 0.0, lines: 0.0 },
  EndWall: { density: 1.2, lines: 0.5 },
  Columns: { density: 30, lines: 0.46 },
  WallFrames: { density: 10, lines: 0.3 },
  Ceiling: { density: 2, lines: 0.16 },
  Benches: { density: 50, lines: 0.75 },
  Pendants: { density: 60, lines: 0.35 },
  Figures: { density: 5000, lines: 0.0, drip: true },
  Frame: { density: 40, lines: 0.8 },
};
const EYE = 1.7;
const VIEW_DIST = 7.2; // how far in front of a screen the walker stops

// Colour wash: the project you're standing at tints the lines and points around its screen (two slots, so
// one project can fade out while the next fades in). Everything far down the hall is also dimmed, so the
// screens stay the brightest thing in view.
const washUniforms = {
  uWashPos: { value: [new THREE.Vector4(), new THREE.Vector4()] }, // xyz = screen centre, w = strength
  uWashCol: { value: [new THREE.Color(), new THREE.Color()] },
  // rings of light sent out by a click on the floor: xy = centre (world x, z), z = radius, w = strength
  uRip: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] },
  uRipCol: { value: [new THREE.Color(), new THREE.Color(), new THREE.Color()] },
};
const washGLSL = /* glsl */ `
  uniform vec4 uWashPos[2];
  uniform vec3 uWashCol[2];
  uniform vec4 uRip[3];
  uniform vec3 uRipCol[3];
  // rgb = tinted colour, a = brightness
  vec4 wash(vec3 p, vec3 base, float depth){
    vec3 c = base; float b = mix(1.0, 0.42, smoothstep(9.0, 30.0, depth));
    for (int i = 0; i < 2; i++) {
      vec3 d = (p - uWashPos[i].xyz) * vec3(0.8, 0.7, 1.0);
      float k = exp(-dot(d, d) / 42.0) * uWashPos[i].w;
      c = mix(c, uWashCol[i], min(k * 1.15, 0.92));
      b += k * 0.45;
    }
    for (int i = 0; i < 3; i++) { // walls, columns and people catch the light as a ring passes them
      float e = (distance(p.xz, uRip[i].xy) - uRip[i].z) / 0.55;
      float k = exp(-e * e) * uRip[i].w;
      c = mix(c, uRipCol[i], min(k, 0.9));
      b += k * 0.9;
    }
    return vec4(c, b);
  }
`;

// hall lines are baked in world space, so `position` is the world position
function washLines(mat) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, washUniforms);
    sh.vertexShader = sh.vertexShader.replace('void main() {', 'varying vec3 vWorld;\nvarying float vDepth;\nvoid main() {')
      .replace('#include <project_vertex>', '#include <project_vertex>\n  vWorld = position; vDepth = -mvPosition.z;');
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', `varying vec3 vWorld;\nvarying float vDepth;\n${washGLSL}\nvoid main() {`)
      .replace('#include <color_fragment>', '#include <color_fragment>\n  vec4 ws = wash(vWorld, diffuseColor.rgb, vDepth); diffuseColor.rgb = ws.rgb; diffuseColor.a *= ws.a;');
  };
  return mat;
}

const pointsVert = /* glsl */ `
  ${washGLSL}
  varying vec3 vCol;
  uniform float uTime, uScale, uFigure;
  attribute float aSeed, aDrip;
  varying float vAlpha;
  varying float vFog;
  void main(){
    vec3 p = position;
    float a = 0.35 + 0.65 * fract(aSeed * 13.7);
    // dripping particles: a share of each figure's points slides down and fades
    if (aDrip > 0.5 && fract(aSeed * 7.3) > 0.88) {
      float k = fract(uTime * (0.05 + 0.08 * fract(aSeed * 3.1)) + aSeed);
      p.y -= k * 0.9;
      a *= 1.0 - k;
    }
    a *= 0.75 + 0.25 * sin(uTime * (1.0 + 3.0 * fract(aSeed * 5.0)) + aSeed * 40.0); // twinkle
    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = (1.2 + 1.6 * fract(aSeed * 17.0)) * uScale / -mv.z;
    vec4 ws = wash(p, vec3(1.0), -mv.z);
    vCol = ws.rgb;
    vAlpha = a * ws.a * (aDrip > 0.5 ? uFigure : 1.0);
    vFog = -mv.z;
  }
`;
const pointsFrag = /* glsl */ `
  uniform float uFog;
  varying vec3 vCol;
  varying float vAlpha;
  varying float vFog;
  void main(){
    float d = length(gl_PointCoord - 0.5);
    float fog = exp(-uFog * uFog * vFog * vFog);
    gl_FragColor = vec4(vCol, smoothstep(0.5, 0.0, d) * vAlpha * fog);
  }
`;

function lookFor(name) {
  const base = name.replace(/[._]\w*$/, '');
  return LOOK[base] ?? (name.startsWith('Frame_') ? LOOK.Frame : { density: 8, lines: 0.4 });
}

function samplePoints(mesh, count, drip) {
  const sampler = new MeshSurfaceSampler(mesh).build();
  const pos = new Float32Array(count * 3), seed = new Float32Array(count), dripA = new Float32Array(count);
  const v = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    sampler.sample(v);
    v.applyMatrix4(mesh.matrixWorld);
    pos.set([v.x, v.y, v.z], i * 3);
    seed[i] = Math.random();
    dripA[i] = drip ? 1 : 0;
  }
  return { pos, seed, dripA };
}

// Keep one point per `cell` metres: clothes, hair and inner layers overlap on the human models, and without
// this those spots pile up into glowing blobs instead of a readable figure.
function evenOut(s, cell) {
  const seen = new Set(), keep = [];
  for (let i = 0; i < s.seed.length; i++) {
    const k = [0, 1, 2].map((a) => Math.floor(s.pos[i * 3 + a] / cell)).join();
    if (!seen.has(k)) { seen.add(k); keep.push(i); }
  }
  return {
    pos: Float32Array.from(keep.flatMap((i) => [s.pos[i * 3], s.pos[i * 3 + 1], s.pos[i * 3 + 2]])),
    seed: Float32Array.from(keep, (i) => s.seed[i]), dripA: Float32Array.from(keep, (i) => s.dripA[i]),
  };
}

function surfaceArea(geo) {
  const p = geo.attributes.position, idx = geo.index;
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  let area = 0;
  const n = idx ? idx.count : p.count;
  for (let i = 0; i < n; i += 3) {
    const [i0, i1, i2] = idx ? [idx.getX(i), idx.getX(i + 1), idx.getX(i + 2)] : [i, i + 1, i + 2];
    a.fromBufferAttribute(p, i0); b.fromBufferAttribute(p, i1); c.fromBufferAttribute(p, i2);
    area += b.sub(a).cross(c.sub(a)).length() / 2;
  }
  return area;
}

// Title card for projects without a logo
function titleTexture(title) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 640;
  const g = cv.getContext('2d');
  g.fillStyle = '#050505'; g.fillRect(0, 0, 1024, 640);
  g.strokeStyle = 'rgba(255,255,255,.25)'; g.strokeRect(24, 24, 976, 592);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.font = '400 120px Anton, Impact, sans-serif'; g.fillText(title, 512, 320);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UV convention
  return t;
}

// Bounds of the artwork inside a logo image: pixels that differ from the corner background
function artBounds(img) {
  const k = Math.min(1, 400 / Math.max(img.width, img.height));
  const w = Math.round(img.width * k), h = Math.round(img.height * k);
  const g = Object.assign(document.createElement('canvas'), { width: w, height: h }).getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0, w, h);
  const d = g.getImageData(0, 0, w, h).data;
  const bg = d.slice(0, 4);
  let x0 = w, y0 = h, x1 = 0, y1 = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    const diff = bg[3] < 128 ? d[i + 3] > 40 : Math.abs(d[i] - bg[0]) + Math.abs(d[i + 1] - bg[1]) + Math.abs(d[i + 2] - bg[2]) > 60;
    if (diff) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  if (x1 < x0) return { x: 0, y: 0, w: img.width, h: img.height };
  return { x: x0 / k, y: y0 / k, w: (x1 - x0 + 1) / k, h: (y1 - y0 + 1) / k };
}

// Logo card: the logo on its own background colour (sampled from the corner).
// Without `fill` the whole image is contain-fit, so full-bleed logos like Vaani's fill the screen.
function logoTexture(img, { fill }) {
  const cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 640;
  const g = cv.getContext('2d');
  g.drawImage(img, 0, 0, 1, 1, 0, 0, 1, 1);
  const [r, gr, b, a] = g.getImageData(0, 0, 1, 1).data;
  g.fillStyle = a > 128 ? `rgb(${r},${gr},${b})` : '#050505';
  g.fillRect(0, 0, 1024, 640);
  const src = fill ? artBounds(img) : { x: 0, y: 0, w: img.width, h: img.height };
  const k = fill ? Math.min(1024 * fill / src.w, 640 * fill / src.h) : Math.min(1024 / src.w, 640 / src.h) * (a > 128 ? 1 : 0.8);
  const w = src.w * k, h = src.h * k;
  g.drawImage(img, src.x, src.y, src.w, src.h, (1024 - w) / 2, (640 - h) / 2, w, h);
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UV convention
  return t;
}

// Soft rectangular falloff for the halo behind each screen
let haloTex;
function haloTexture() {
  if (haloTex) return haloTex;
  const cv = document.createElement('canvas');
  cv.width = 512; cv.height = 340;
  const g = cv.getContext('2d');
  g.shadowColor = '#fff'; g.shadowBlur = 60; g.fillStyle = '#fff';
  g.fillRect(100, 100, 312, 140);
  haloTex = new THREE.CanvasTexture(cv);
  return haloTex;
}

// Glowing border in the project colour: an over-bright rim the bloom picks up, plus a halo behind.
// Screen planes are 4.4 x 2.75 in local XY, facing +Z.
const SW = 2.2, SH = 1.375, RIM = 0.06;
function screenGlow(color) {
  const ring = new THREE.Shape([[-SW - RIM, -SH - RIM], [SW + RIM, -SH - RIM], [SW + RIM, SH + RIM], [-SW - RIM, SH + RIM]].map(([x, y]) => new THREE.Vector2(x, y)));
  ring.holes.push(new THREE.Path([[-SW, -SH], [-SW, SH], [SW, SH], [SW, -SH]].map(([x, y]) => new THREE.Vector2(x, y))));
  const base = new THREE.Color(color);
  const rim = new THREE.Mesh(new THREE.ShapeGeometry(ring), new THREE.MeshBasicMaterial({ color: base.clone(), toneMapped: false, fog: true }));
  rim.position.z = 0.01;
  // sized so the texture's solid core (312x140 of 512x340) sits under the screen and its blur spills past the rim
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(SW * 2 * 1.64, SH * 2 * 2.43), new THREE.MeshBasicMaterial({
    map: haloTexture(), color: base.clone(), transparent: true, opacity: 0.3, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, fog: true,
  }));
  halo.position.z = -0.03;
  return { rim, halo, base };
}

// Screen picture: the logo at rest; while awake it flips through the project's designs in slices. A design is
// always shown whole, over a dark blur of itself that fills the rest of the wide screen.
const BLANK = new THREE.DataTexture(new Uint8Array([5, 5, 5, 255]), 1, 1);
BLANK.needsUpdate = true;
const SCREEN_ASPECT = 1.6;
function screenMaterial() {
  const u = {
    uFrom: { value: BLANK }, uTo: { value: BLANK }, uAspect: { value: new THREE.Vector2(SCREEN_ASPECT, SCREEN_ASPECT) },
    uFlip: { value: 1 }, uDim: { value: 1 }, uSeed: { value: 0 },
  };
  const mat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false, fog: true, map: BLANK });
  mat.color.setScalar(0.85);
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.fragmentShader = sh.fragmentShader.replace('void main() {', /* glsl */ `
      uniform sampler2D uFrom, uTo;
      uniform vec2 uAspect;
      uniform float uFlip, uDim, uSeed;
      float hash(float n){ return fract(sin(n * 91.7 + uSeed * 13.1) * 4375.85); }
      vec3 art(sampler2D tex, float aspect, vec2 uv){
        float k = aspect / ${SCREEN_ASPECT.toFixed(1)};
        vec2 c = uv - 0.5;
        vec2 q = c * vec2(max(1.0 / k, 1.0), max(k, 1.0));    // whole design
        vec2 b = c * vec2(min(1.0 / k, 1.0), min(k, 1.0));    // its blur, filling the screen
        vec2 e = smoothstep(0.5 + fwidth(q), vec2(0.5), abs(q));
        vec3 blur = (textureLod(tex, b + 0.5 + vec2(0.03, 0.02), 6.0).rgb + textureLod(tex, b + 0.5 - vec2(0.03, 0.02), 6.0).rgb) * 0.09;
        return mix(blur, texture2D(tex, q + 0.5).rgb, e.x * e.y);
      }
      void main() {`).replace('#include <map_fragment>', /* glsl */ `
      {
        float slice = floor(vMapUv.y * 16.0);
        float busy = uFlip * (1.0 - uFlip) * 4.0;
        vec2 uv = vMapUv + vec2((hash(slice) - 0.5) * 0.16 * busy, 0.0);
        vec3 pic = uFlip >= 1.0 ? art(uTo, uAspect.y, uv)
          : mix(art(uFrom, uAspect.x, uv), art(uTo, uAspect.y, uv), step(hash(slice + 31.0), uFlip));
        diffuseColor.rgb *= pic * uDim;
      }`);
  };
  return { mat, u };
}

// Rings of light on the floor, sent out by a click or tap. The ring also lights the floor grid it crosses.
const RING_REACH = 17, RING_SPEED = 6.5;
function floorRings(w, l) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, l), new THREE.ShaderMaterial({
    uniforms: { uRip: washUniforms.uRip, uRipCol: washUniforms.uRipCol, uFog: { value: 0.034 } },
    vertexShader: /* glsl */ `
      varying vec2 vP; varying float vDepth;
      void main(){ vec4 p = modelMatrix * vec4(position, 1.0); vP = p.xz; vec4 mv = viewMatrix * p; vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform vec4 uRip[3]; uniform vec3 uRipCol[3]; uniform float uFog;
      varying vec2 vP; varying float vDepth;
      void main(){
        vec2 g = abs(fract(vP / 1.5 - 0.5) - 0.5) * 1.5 / max(fwidth(vP), vec2(0.004));
        float grid = max(1.0 - min(g.x, g.y), 0.0);
        vec3 c = vec3(0.0);
        for (int i = 0; i < 3; i++) {
          float e = distance(vP, uRip[i].xy) - uRip[i].z;
          float ring = exp(-e * e * 90.0) + (e < 0.0 ? exp(e * 1.6) * (0.10 + 0.7 * grid) : 0.0);
          c += uRipCol[i] * ring * uRip[i].w * 1.4;
        }
        gl_FragColor = vec4(c * exp(-uFog * uFog * vDepth * vDepth), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2;
  m.visible = false;
  return m;
}

// Pool of the project's colour on the floor in front of its screen. The falloff is computed in the shader:
// as a canvas texture it could come back with stray dark pixels (some browsers add noise to canvases), which
// showed up as black specks all over the lit floor.
function floorPool(color) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(11, 13), new THREE.ShaderMaterial({
    uniforms: { uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uFog: { value: 0.034 } },
    vertexShader: /* glsl */ `
      varying vec2 vUv; varying float vDepth;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDepth = -mv.z; gl_Position = projectionMatrix * mv; }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity, uFog;
      varying vec2 vUv; varying float vDepth;
      void main(){
        float a = pow(max(0.0, 1.0 - length(vUv - 0.5) * 2.0), 1.8);
        gl_FragColor = vec4(uColor * exp(-uFog * uFog * vDepth * vDepth), a * uOpacity);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false,
  }));
  m.rotation.x = -Math.PI / 2;
  return m;
}

// Visitors: people standing still in front of the work (figures.glb, tools/build_figures.py). Each was baked at
// `at`, facing the screen at `facing`; here they are re-placed around every project's screen and turned to it.
const PEOPLE = {
  buns: { mesh: 'Figures_00', at: [-1.6, -10], facing: [-3, -14] },
  tall: { mesh: 'Figures_01', at: [1.2, -12.5], facing: [-3, -14] },
  hat: { mesh: 'Figures_06', at: [-2, -49], facing: [3, -53] },
};
// Per screen, in walking order: [who, a, d, height, flip, turn]
// a = across the hall toward the screen's side, d = metres in front of it. Spots are clear of the line from the
// walker's stop to the screen's label, so nobody stands on a project name. Height, flip and a small turn away
// from dead-centre keep repeats of a person from looking like copies.
const CROWD = [
  [['buns', 0.6, 1.2, 1, 1, 0.1], ['hat', -0.15, 1.7, 1.06, 1, -0.12], ['tall', 4.9, 2.0, 1, 1, 0.1]],
  [['tall', 0.15, 1.4, 1.03, -1, -0.1], ['buns', 4.9, 1.6, 1.02, -1, 0]],
  [['hat', 0.1, 1.2, 1.04, -1, 0.1], ['tall', 4.8, 1.9, 1.02, 1, -0.1]],
  [['buns', 0.15, 1.3, 0.98, -1, 0], ['hat', 4.9, 2.1, 1.05, 1, 0.12]],
  [['hat', -0.15, 1.7, 1.05, -1, 0.05], ['tall', 0.6, 1.1, 0.98, 1, -0.1], ['buns', 4.8, 1.6, 1, 1, 0.1]],
  [['hat', 0.15, 1.3, 1.05, 1, 0], ['tall', 4.9, 1.9, 1.02, -1, 0.1]],
];
function placeVisitors(root, figures) {
  const slots = root.children.filter((o) => o.name.startsWith('Screen_')).sort((a, b) => b.position.z - a.position.z);
  slots.forEach((slot, i) => CROWD[i % CROWD.length].forEach(([who, a, d, height, flip, turn], n) => {
    const { mesh, at, facing } = PEOPLE[who];
    const x = Math.sign(slot.position.x) * a, z = slot.position.z + d;
    const baked = Math.atan2(facing[0] - at[0], facing[1] - at[1]); // the way the mesh faces as it is
    const body = figures.getObjectByName(mesh).clone();
    body.position.set(0, 0, 0);
    body.rotation.set(0, -baked, 0);
    const m = new THREE.Group();
    body.name = `Figures_v${i}${n}`;
    m.add(body);
    m.scale.set(flip * height, height, height);
    m.position.set(x, 0, z);
    m.rotation.y = Math.atan2(slot.position.x - x, slot.position.z - z) + turn;
    root.add(m);
  }));
}

// The Blender hall has five screen slots. Each extra project gets a copy of the furthest screen + frame,
// one bay (13 m) further down the hall on the opposite wall, so the sides keep alternating.
function addSlots(root, wanted) {
  const slots = () => root.children.filter((o) => o.name.startsWith('Screen_')).sort((a, b) => b.position.z - a.position.z);
  for (let s = slots(), n = 1; s.length < wanted; s = slots(), n++) {
    const last = s[s.length - 1], prev = s[s.length - 2];
    const frame = root.getObjectByName(last.name.replace('Screen_', 'Frame_'));
    const z = last.position.z - (prev.position.z - last.position.z);
    for (const src of [last, frame]) {
      const c = src.clone();
      c.name = src.name.replace(/_(.*)$/, `_extra${n}`);
      c.position.set(prev.position.x, src.position.y, z);
      c.quaternion.copy(prev.quaternion);
      root.add(c);
    }
  }
}

export async function createHall(canvas, { onHover, onStop } = {}) {
  const loader = new GLTFLoader();
  const [gltf, figures, manifest] = await Promise.all([
    loader.loadAsync('models/hall.glb'),
    loader.loadAsync('models/figures.glb'),
    fetch('media/manifest.json', { cache: 'no-cache' }).then((r) => r.json()),
    document.fonts.load('400 120px Anton').catch(() => {}), // title cards are drawn once, so the font must be in first
  ]);

  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  const dpr = Math.min(devicePixelRatio, 1.75);
  renderer.setPixelRatio(dpr);
  renderer.setClearColor(0x000000, 1);
  const scene = new THREE.Scene();
  const FOG = 0.034;
  scene.fog = new THREE.FogExp2(0x000000, FOG);
  const camera = new THREE.PerspectiveCamera(62, 1, 0.05, 200);

  const root = gltf.scene;
  root.getObjectByName('Figures')?.removeFromParent(); // the block figures
  addSlots(root, PROJECTS.length);
  placeVisitors(root, figures.scene);
  root.updateMatrixWorld(true);
  const FIGURE = 0.62; // how bright the visitors are drawn
  const pointsMat = new THREE.ShaderMaterial({
    vertexShader: pointsVert, fragmentShader: pointsFrag,
    uniforms: { uTime: { value: 0 }, uScale: { value: 1 }, uFog: { value: FOG }, uFigure: { value: FIGURE }, ...washUniforms },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
  });

  const screens = [];
  const BODY = new THREE.MeshBasicMaterial({ color: 0x000000, fog: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: 4, polygonOffsetUnits: 4 });
  const allPos = [], allSeed = [], allDrip = [];
  const lineGroups = {};
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.startsWith('Screen_')) {
      const id = o.name.slice(7);
      screens.push({ id, mesh: o });
      return;
    }
    const look = lookFor(o.name);
    if (look.lines > 0) {
      const edges = new THREE.EdgesGeometry(o.geometry, 25);
      edges.applyMatrix4(o.matrixWorld);
      const mat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: look.lines, fog: true, depthWrite: false });
      if (!o.name.startsWith('Frame_')) washLines(mat);
      const ls = new THREE.LineSegments(edges, mat);
      ls.name = o.name;
      scene.add(ls);
      lineGroups[o.name] = ls;
    }
    if (look.density > 0) {
      const n = Math.min(400000, Math.round(surfaceArea(o.geometry) * look.density));
      const s = look.drip ? evenOut(samplePoints(o, n, true), 0.022) : samplePoints(o, n, false);
      if (look.drip) { // a visitor's body hides what's behind it, so floor lines don't run through people
        const body = new THREE.Mesh(o.geometry, BODY);
        body.matrixAutoUpdate = false;
        body.matrix.copy(o.matrixWorld);
        body.renderOrder = -1;
        scene.add(body);
      }
      allPos.push(s.pos); allSeed.push(s.seed); allDrip.push(s.dripA);
    }
  });

  // one draw call for every point in the hall
  const cat = (arrs) => { const out = new Float32Array(arrs.reduce((n, a) => n + a.length, 0)); let o = 0; for (const a of arrs) { out.set(a, o); o += a.length; } return out; };
  const pgeo = new THREE.BufferGeometry();
  pgeo.setAttribute('position', new THREE.BufferAttribute(cat(allPos), 3));
  pgeo.setAttribute('aSeed', new THREE.BufferAttribute(cat(allSeed), 1));
  pgeo.setAttribute('aDrip', new THREE.BufferAttribute(cat(allDrip), 1));
  const cloud = new THREE.Points(pgeo, pointsMat);
  cloud.frustumCulled = false;
  scene.add(cloud);

  // floor: dark mirror + faint grid, like the glossy floor in the reference
  const floorBox = new THREE.Box3().setFromObject(root.getObjectByName('Floor'));
  const fw = floorBox.max.x - floorBox.min.x, fl = floorBox.max.z - floorBox.min.z, fz = (floorBox.max.z + floorBox.min.z) / 2;
  const mirror = new Reflector(new THREE.PlaneGeometry(fw, fl), {
    textureWidth: Math.round(innerWidth * dpr * 0.5), textureHeight: Math.round(innerHeight * dpr * 0.5), color: 0x555555,
  });
  mirror.rotation.x = -Math.PI / 2; mirror.position.set(0, 0, fz);
  // the visitors' reflections are dimmer than the visitors, so they stay behind the text at the bottom of the screen
  const reflect = mirror.onBeforeRender;
  mirror.onBeforeRender = (...args) => {
    pointsMat.uniforms.uFigure.value = FIGURE * 0.3;
    reflect.apply(mirror, args);
    pointsMat.uniforms.uFigure.value = FIGURE;
    pointsMat.uniformsNeedUpdate = true;
  };
  scene.add(mirror);
  const rings = floorRings(fw, fl);
  rings.position.set(0, 0.008, fz);
  scene.add(rings);
  const tint = new THREE.Mesh(new THREE.PlaneGeometry(fw, fl), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.88 }));
  tint.rotation.x = -Math.PI / 2; tint.position.set(0, 0.002, fz);
  scene.add(tint);
  const grid = [];
  for (let x = Math.ceil(floorBox.min.x / 1.5) * 1.5; x <= floorBox.max.x; x += 1.5) grid.push(x, 0.004, floorBox.min.z, x, 0.004, floorBox.max.z);
  for (let z = Math.ceil(floorBox.min.z / 1.5) * 1.5; z <= floorBox.max.z; z += 1.5) grid.push(floorBox.min.x, 0.004, z, floorBox.max.x, 0.004, z);
  const ggeo = new THREE.BufferGeometry(); ggeo.setAttribute('position', new THREE.Float32BufferAttribute(grid, 3));
  scene.add(new THREE.LineSegments(ggeo, new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.07, fog: true })));

  // screens: cover image (first in the project) or a title card while empty
  const texLoader = new THREE.TextureLoader();
  // Blender's screens are just slots: hand them to PROJECTS in walking order (entrance = high z)
  const zOf = (m) => new THREE.Box3().setFromObject(m).getCenter(new THREE.Vector3()).z;
  screens.sort((a, b) => zOf(b.mesh) - zOf(a.mesh));
  screens.forEach((s, i) => { s.slot = s.id; s.id = PROJECTS[i].id; });
  const stops = [];
  for (const s of screens) {
    const info = PROJECTS.find((p) => p.id === s.id);
    const imgs = manifest[s.id] ?? [];
    const { mat, u } = screenMaterial();
    const setLogo = (tex) => { s.pics[0].tex = tex; if (s.shown === 0) u.uTo.value = tex; };
    s.u = u;
    s.pics = [{ tex: BLANK, aspect: SCREEN_ASPECT }]; // [0] is the logo; designs join when you get near
    s.shown = 0; s.flippedAt = 0; s.wokeAt = -9;
    s.designs = [...new Set([0, 1, 2].map((k) => Math.floor(k * imgs.length / 3)))].map((k) => imgs[k]).filter(Boolean);
    if (info.logo) texLoader.load(info.logo, (t) => setLogo(logoTexture(t.image, info)));
    else setLogo(titleTexture(info.title));
    s.mesh.material = mat;
    scene.add(s.mesh); // re-parent into our scene (keeps world transform below)
    s.mesh.matrixAutoUpdate = false;
    s.rest = s.mesh.matrixWorld.clone();
    s.tilt = new THREE.Vector2();
    s.aim = new THREE.Vector3(); // where on the screen the cursor points
    s.title = info.title;
    s.count = imgs.length;
    s.center = new THREE.Box3().setFromObject(s.mesh).getCenter(new THREE.Vector3());
    const nAttr = s.mesh.geometry.attributes.normal;
    s.normal = new THREE.Vector3().fromBufferAttribute(nAttr, 0).transformDirection(s.mesh.matrixWorld);
    // walker stops on the centre line, VIEW_DIST metres before the screen
    s.stopZ = s.center.z + VIEW_DIST;
    s.frame = Object.values(lineGroups).find((l) => l.name === `Frame_${s.slot}`);
    s.frame?.material.color.set(info.color);
    s.glow = screenGlow(info.color);
    s.glow.level = 1.8;
    s.mesh.add(s.glow.rim, s.glow.halo);
    s.wash = 0;
    s.pool = floorPool(info.color);
    s.pool.position.set(s.center.x * 0.75, 0.006, s.center.z + 1.5);
    scene.add(s.pool);
    stops.push(s.stopZ);
  }
  const START_Z = floorBox.max.z - 3, END_Z = stops[stops.length - 1] - 6;

  // --- post ---
  const composer = new EffectComposer(renderer, { frameBufferType: THREE.HalfFloatType });
  composer.addPass(new RenderPass(scene, camera));
  const bloom = new BloomEffect({ intensity: 1.25, luminanceThreshold: 0.42, luminanceSmoothing: 0.25, mipmapBlur: true, radius: 0.7 });
  const noise = new NoiseEffect({ blendFunction: BlendFunction.OVERLAY }); noise.blendMode.opacity.value = 0.22;
  const vignette = new VignetteEffect({ darkness: 0.72, offset: 0.28 });
  composer.addPass(new EffectPass(camera, bloom, noise, vignette));

  function resize() {
    const w = innerWidth, h = innerHeight;
    renderer.setSize(w, h);
    composer.setSize(w, h);
    camera.aspect = w / h;
    camera.fov = w / h < 1 ? 78 : 62;
    camera.updateProjectionMatrix();
    pointsMat.uniforms.uScale.value = h * dpr * 0.5 / Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * 0.02;
  }
  resize();
  addEventListener('resize', resize);

  // --- walking ---
  let z = START_Z, target = START_Z, lastInput = 0;
  let jumpTimer;
  const clampZ = (v) => Math.min(START_Z, Math.max(END_Z, v));
  function walk(dz) { target = clampZ(target - dz); lastInput = performance.now(); }
  const onWheel = (e) => { if (!active) return; walk(e.deltaY * (e.deltaMode ? 0.6 : 0.012)); };
  addEventListener('wheel', onWheel, { passive: true });
  // swipe walks; a flick keeps gliding in proportion to its speed
  let touchY = null, touchV = 0, touchT = 0;
  addEventListener('touchstart', (e) => { touchY = e.touches[0].clientY; touchV = 0; touchT = performance.now(); }, { passive: true });
  addEventListener('touchmove', (e) => {
    if (!active || touchY == null) return;
    const y = e.touches[0].clientY, now = performance.now();
    walk((touchY - y) * 0.03);
    touchV = THREE.MathUtils.lerp(touchV, (touchY - y) / Math.max(1, now - touchT), 0.5);
    touchY = y; touchT = now;
  }, { passive: true });
  addEventListener('touchend', () => {
    if (active && touchY != null && performance.now() - touchT < 80) walk(THREE.MathUtils.clamp(touchV * 9, -14, 14));
    touchY = null;
  }, { passive: true });
  addEventListener('keydown', (e) => {
    if (!active) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowRight') walk(2);
    if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') walk(-2);
  });

  // mouse drives hover + a little look-around; touch has neither (a swipe walks instead)
  const coarse = matchMedia('(pointer: coarse)').matches;
  const mouse = new THREE.Vector2(), look = new THREE.Vector2();
  const ndc = (x, y, v = new THREE.Vector2()) => v.set((x / innerWidth) * 2 - 1, -(y / innerHeight) * 2 + 1);
  addEventListener('pointermove', (e) => { if (e.pointerType !== 'touch') ndc(e.clientX, e.clientY, mouse); });

  // --- hover + click on screens ---
  const ray = new THREE.Raycaster();
  let hovered = null;
  function pick(at = mouse) {
    ray.setFromCamera(at, camera);
    const hit = ray.intersectObjects(screens.map((s) => s.mesh), false)[0];
    if (!hit || hit.distance >= 30) return null;
    const s = screens.find((x) => x.mesh === hit.object);
    s.mesh.worldToLocal(s.aim.copy(hit.point));
    return s;
  }

  // --- screens wake up when pointed at (on touch: when you stop at one) ---
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function loadDesigns(s) {
    if (s.loading) return;
    s.loading = true;
    s.designs.forEach((d) => texLoader.load(d.src, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.flipY = false; // glTF UV convention
      tex.anisotropy = 4;
      renderer.initTexture(tex); // upload now, not in the middle of a flip
      s.pics.push({ tex, aspect: d.w / d.h });
    }));
  }
  function flipTo(s, i, t) {
    s.u.uFrom.value = s.pics[s.shown].tex; s.u.uTo.value = s.pics[i].tex;
    s.u.uAspect.value.set(s.pics[s.shown].aspect, s.pics[i].aspect);
    s.u.uSeed.value = Math.random();
    s.shown = i; s.flippedAt = t;
  }
  const FLIP = 0.4, HOLD = 1.7; // seconds
  const turn = new THREE.Matrix4(), turnE = new THREE.Euler();
  function animateScreen(s, awake, t, dt) {
    const since = t - s.flippedAt;
    s.u.uFlip.value = calm ? 1 : Math.min(1, since / FLIP);
    if (since > FLIP) {
      if (awake && s.pics.length > 1) {
        if (s.shown === 0) { s.wokeAt = t; flipTo(s, 1, t); }
        else if (since > HOLD && s.pics.length > 2) flipTo(s, (s.shown % (s.pics.length - 1)) + 1, t);
      } else if (!awake && s.shown !== 0) flipTo(s, 0, t);
    }
    // two quick dips, like a tube starting
    const k = t - s.wokeAt;
    s.u.uDim.value = calm || k > 0.5 ? 1 : k < 0.07 ? 0.25 : k < 0.2 ? 0.9 : k < 0.27 ? 0.45 : 1;
    // the corner you point at leans toward you; on touch the screen sways slowly instead
    const ax = !awake || calm ? 0 : coarse ? Math.sin(t * 0.9) * 0.5 : s.aim.x / SW;
    const ay = !awake || calm || coarse ? 0 : s.aim.y / SH;
    const ease = 1 - Math.exp(-dt * 5);
    s.tilt.x += (ay * 0.09 - s.tilt.x) * ease;
    s.tilt.y += (-ax * 0.13 - s.tilt.y) * ease;
    s.mesh.matrix.multiplyMatrices(s.rest, turn.makeRotationFromEuler(turnE.set(s.tilt.x, s.tilt.y, 0)));
    s.mesh.matrixWorldNeedsUpdate = true;
  }

  // --- rings of light on the floor ---
  const ringList = washUniforms.uRip.value;
  const floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), spot = new THREE.Vector3();
  let nextRing = 0;
  function ringAt(x, y) {
    ray.setFromCamera(ndc(x, y), camera);
    if (!ray.ray.intersectPlane(floorPlane, spot) || spot.distanceTo(camera.position) > 40 || Math.abs(spot.x) > fw / 2) return;
    const s = screens.reduce((p, q) => (q.center.distanceToSquared(spot) < p.center.distanceToSquared(spot) ? q : p));
    ringList[nextRing].set(spot.x, spot.z, 0.01, 1);
    washUniforms.uRipCol.value[nextRing].copy(s.glow.base);
    nextRing = (nextRing + 1) % ringList.length;
  }
  function animateRings(dt) {
    for (const r of ringList) {
      if (r.w <= 0) continue;
      r.z += dt * RING_SPEED;
      r.w = Math.max(0, 1 - r.z / RING_REACH) ** 1.4;
    }
    rings.visible = ringList.some((r) => r.w > 0);
  }

  function nearest() {
    let best = null, bd = Infinity;
    for (const s of screens) { const d = Math.abs(z - s.stopZ); if (d < bd) { bd = d; best = s; } }
    return { s: best, d: bd };
  }

  // --- labels that follow each screen ---
  const labels = screens.map((s, i) => {
    const el = document.createElement('div');
    el.className = 'screen-label';
    el.innerHTML = `<span>${String(i + 1).padStart(2, '0')}</span> ${s.title}<em>${s.count ? s.count + ' works' : 'soon'}</em>`;
    document.getElementById('labels').append(el);
    return el;
  });
  const tmp = new THREE.Vector3();

  const clock = new THREE.Clock();
  let active = false, raf, stopShown = null;
  const lookAt = new THREE.Vector3(), lookAtSmooth = new THREE.Vector3(0, EYE, START_Z - 10);

  function frame() {
    raf = requestAnimationFrame(frame);
    const dt = Math.min(clock.getDelta(), 0.05);
    const t = clock.elapsedTime;
    pointsMat.uniforms.uTime.value = t;

    // soft magnet: once input settles, ease into the closest stop if near
    const { s: near, d } = nearest();
    // (only once the walk has settled, so a long goTo isn't captured by stops it passes)
    if (performance.now() - lastInput > 450 && Math.abs(target - z) < 0.6 && d < 3.2) target += (near.stopZ - target) * (1 - Math.exp(-dt * 2.5));
    z += (target - z) * (1 - Math.exp(-dt * 3.2));

    // gaze: straight ahead, turning toward a screen as you reach its stop
    const w = THREE.MathUtils.smoothstep(4.5 - Math.abs(z - near.stopZ), 0, 3.5);
    lookAt.set(0, EYE + 0.2, z - 12).lerp(tmp.copy(near.center), w * 0.85);
    lookAtSmooth.lerp(lookAt, 1 - Math.exp(-dt * 4));
    look.lerp(mouse, 1 - Math.exp(-dt * 3));
    camera.position.set(Math.sin(t * 0.4) * 0.03 - look.x * 0.25, EYE + Math.sin(t * 0.9) * 0.015 + look.y * 0.1, z);
    camera.lookAt(lookAtSmooth.x + look.x * 1.2, lookAtSmooth.y + look.y * 0.6, lookAtSmooth.z);

    // hover state
    const h = coarse ? null : pick();
    if (h !== hovered) {
      hovered = h;
      canvas.style.cursor = h ? 'pointer' : '';
      onHover?.(h ? { id: h.id, title: h.title } : null);
    }
    for (const s of screens) {
      const on = s === hovered || (s === near && w > 0.6);
      s.glow.level = THREE.MathUtils.lerp(s.glow.level, on ? 4 : 1.8, 1 - Math.exp(-dt * 5));
      s.glow.rim.material.color.copy(s.glow.base).multiplyScalar(s.glow.level * (1 + 0.06 * Math.sin(t * 2.2 + s.center.z)));
      s.glow.halo.material.opacity = s.glow.level * 0.12;
      if (s.frame) s.frame.material.opacity = THREE.MathUtils.lerp(s.frame.material.opacity, on ? 1 : 0.55, 1 - Math.exp(-dt * 6));
    }
    if (w > 0.15) loadDesigns(near);
    if (hovered) loadDesigns(hovered);
    for (const s of screens) animateScreen(s, s === hovered || (coarse && s === near && w > 0.9), t, dt);
    animateRings(dt);
    // the hall takes on the colour of the project you're at
    for (const s of screens) {
      s.wash = THREE.MathUtils.lerp(s.wash, s === near ? w : 0, 1 - Math.exp(-dt * 2.5));
      s.pool.material.uniforms.uOpacity.value = s.wash * 0.2;
      s.pool.visible = s.wash > 0.005;
    }
    const [w0, w1] = [...screens].sort((a, b) => b.wash - a.wash);
    [w0, w1].forEach((s, i) => {
      washUniforms.uWashPos.value[i].set(s.center.x, s.center.y, s.center.z, s.wash);
      washUniforms.uWashCol.value[i].copy(s.glow.base);
    });
    const atStop = w > 0.6 ? near : null;
    if (atStop !== stopShown) { stopShown = atStop; onStop?.(atStop ? { id: atStop.id, title: atStop.title } : null); }

    // labels under screens
    screens.forEach((s, i) => {
      tmp.copy(s.center); tmp.y -= 1.75;
      const dist = camera.position.distanceTo(tmp);
      tmp.project(camera);
      const el = labels[i];
      const visible = tmp.z < 1 && dist < 34;
      el.style.opacity = visible ? Math.min(1, (34 - dist) / 10) * (s === hovered || s === atStop ? 1 : 0.6) : 0;
      el.style.transform = `translate(${(tmp.x * 0.5 + 0.5) * innerWidth}px, ${(-tmp.y * 0.5 + 0.5) * innerHeight}px) translate(-50%, 0)`;
    });

    composer.render(dt);
  }

  if (import.meta.env.DEV) window.__hall = { camera, screens, scene, stops };

  return {
    start() { if (active) return; active = true; clock.start(); frame(); },
    pause() { active = false; cancelAnimationFrame(raf); },
    resume() { if (!active) { active = true; clock.getDelta(); frame(); } },
    hovered: () => hovered && { id: hovered.id, title: hovered.title },
    screenAt(x, y) { const s = pick(ndc(x, y)); return s && { id: s.id, title: s.title }; },
    ripple: ringAt,
    goTo(id) { const s = screens.find((x) => x.id === id); if (s) { target = s.stopZ; lastInput = performance.now(); } },
    // top-bar jump: a quick fade to black, cut straight to the screen, fade back in (no fly-through)
    jumpTo(id) {
      const s = screens.find((x) => x.id === id);
      if (!s) return;
      if (Math.abs(z - s.stopZ) < 0.5) return;
      const els = [canvas, document.getElementById('labels')];
      clearTimeout(jumpTimer);
      els.forEach((el) => { el.style.transition = 'opacity .2s ease'; el.style.opacity = '0'; });
      jumpTimer = setTimeout(() => {
        z = target = s.stopZ;
        lastInput = performance.now();
        lookAtSmooth.set(0, EYE + 0.2, z - 12).lerp(s.center, 0.85);
        els.forEach((el) => { el.style.transition = 'opacity .35s ease'; el.style.opacity = ''; });
        jumpTimer = setTimeout(() => els.forEach((el) => { el.style.transition = ''; }), 400);
      }, 220);
    },
    stopFor(id) { return screens.find((x) => x.id === id); },
    progress: () => (START_Z - z) / (START_Z - END_Z),
    current: () => stopShown && { id: stopShown.id, title: stopShown.title },
  };
}
