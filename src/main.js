// Prism Drape: a Verlet cloth with a thin-film holographic shader, tuned live with Tweakpane.
import * as THREE from 'three';
import { Pane } from 'tweakpane';
import * as EssentialsPlugin from '@tweakpane/plugin-essentials';
import { Cloth } from './cloth.js';
import { vertex, fragment } from './holo.js';

// ── scene ────────────────────────────────────────────────────────────────
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
document.body.prepend(renderer.domElement);

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(40, innerWidth / innerHeight, 0.1, 100);
camera.position.set(0, 0.2, 10.5);

// ── cloth ────────────────────────────────────────────────────────────────
const SEG = 48, W = 4.2, H = 4.2;
const geometry = new THREE.PlaneGeometry(W, H, SEG, SEG);
geometry.translate(0, 0.6, 0);
const cloth = new Cloth(geometry, SEG, SEG);

const uniforms = {
  uTime: { value: 0 },
  uMap: { value: defaultPrint() },
  uMapMix: { value: 0.55 },
  uIridescence: { value: 1 },
  uFilm: { value: 2.4 },
  uHueShift: { value: 0 },
  uHueSpeed: { value: 0.04 },
  uSaturation: { value: 0.8 },
  uFresnel: { value: 2.2 },
  uSpecular: { value: 1.4 },
  uSparkle: { value: 0.6 },
  uSparkleSize: { value: 260 },
  uBands: { value: 1.6 },
  uBase: { value: new THREE.Color('#bcc3d6') },
  uLightDir: { value: new THREE.Vector3(-0.4, 0.7, 0.6).normalize() },
};
const material = new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, side: THREE.DoubleSide });
const mesh = new THREE.Mesh(geometry, material);
scene.add(mesh);

// ── params ───────────────────────────────────────────────────────────────
const params = {
  pins: 'corners', gravity: 9, wind: 4, damping: 0.012, stiffness: 1, iterations: 8,
  floor: true, floorY: -2.6, background: '#07070a', spin: 0.15,
};
cloth.setPins(params.pins);

// ── grab & throw ─────────────────────────────────────────────────────────
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane();
const setNdc = (e) => ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
renderer.domElement.addEventListener('pointerdown', (e) => {
  setNdc(e);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObject(mesh)[0];
  if (!hit) return;
  const local = mesh.worldToLocal(hit.point.clone());
  cloth.grab = cloth.nearest(local);
  cloth.grabTarget.copy(local);
  plane.setFromNormalAndCoplanarPoint(camera.getWorldDirection(new THREE.Vector3()).negate(), hit.point);
  renderer.domElement.setPointerCapture(e.pointerId);
  renderer.domElement.classList.add('grabbing');
});
renderer.domElement.addEventListener('pointermove', (e) => {
  if (cloth.grab < 0) return;
  setNdc(e);
  ray.setFromCamera(ndc, camera);
  const p = new THREE.Vector3();
  if (ray.ray.intersectPlane(plane, p)) cloth.grabTarget.copy(mesh.worldToLocal(p));
});
const release = () => { cloth.grab = -1; renderer.domElement.classList.remove('grabbing'); };
renderer.domElement.addEventListener('pointerup', release);
renderer.domElement.addEventListener('pointercancel', release);

// ── image print (drop or load) ──────────────────────────────────────────
function useImage(file) {
  if (!file?.type.startsWith('image/')) return;
  new THREE.TextureLoader().load(URL.createObjectURL(file), (t) => {
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    uniforms.uMap.value.dispose();
    uniforms.uMap.value = t;
  });
}
const drop = document.getElementById('drop');
addEventListener('dragover', (e) => { e.preventDefault(); drop.classList.add('on'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) drop.classList.remove('on'); });
addEventListener('drop', (e) => { e.preventDefault(); drop.classList.remove('on'); useImage(e.dataTransfer.files[0]); });
const picker = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*' });
picker.onchange = () => useImage(picker.files[0]);

// default print: generated so the project ships with no image assets
function defaultPrint() {
  const c = Object.assign(document.createElement('canvas'), { width: 1024, height: 1024 });
  const g = c.getContext('2d');
  g.fillStyle = '#111'; g.fillRect(0, 0, 1024, 1024);
  for (let i = 0; i < 1024; i += 64) { g.fillStyle = i % 128 ? '#1c1c1c' : '#0d0d0d'; g.fillRect(0, i, 1024, 32); }
  g.fillStyle = '#fff'; g.textAlign = 'center';
  g.font = '900 230px system-ui, sans-serif'; g.fillText('PRISM', 512, 470);
  g.font = '900 230px system-ui, sans-serif'; g.fillText('DRAPE', 512, 690);
  g.font = '600 40px ui-monospace, monospace'; g.fillText('AAYUSH CHOUHAN · 2026', 512, 830);
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.strokeRect(40, 40, 944, 944);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// ── debug panel (Tweakpane) ─────────────────────────────────────────────
const pane = new Pane({ title: 'Prism Drape', expanded: innerWidth > 700 });
pane.registerPlugin(EssentialsPlugin);
const fps = pane.addBlade({ view: 'fpsgraph', label: 'fps', rows: 2 });

const tabs = pane.addTab({ pages: [{ title: 'Cloth' }, { title: 'Holo' }, { title: 'Scene' }] });
const [tCloth, tHolo, tScene] = tabs.pages;
const u = (page, key, opts) => page.addBinding(uniforms[key], 'value', opts);

tCloth.addBinding(params, 'pins', { options: { 'top edge': 'top edge', corners: 'corners', 'one corner': 'one corner', free: 'free' } }).on('change', (e) => cloth.setPins(e.value));
tCloth.addBinding(params, 'gravity', { min: 0, max: 30 });
tCloth.addBinding(params, 'wind', { min: 0, max: 30 });
tCloth.addBinding(params, 'damping', { min: 0, max: 0.1, step: 0.001 });
tCloth.addBinding(params, 'stiffness', { min: 0.1, max: 1 });
tCloth.addBinding(params, 'iterations', { min: 1, max: 20, step: 1 });
tCloth.addBinding(params, 'floor');
tCloth.addButton({ title: 'Reset cloth' }).on('click', () => cloth.reset());

const film = tHolo.addFolder({ title: 'Thin film' });
u(film, 'uIridescence', { label: 'iridescence', min: 0, max: 1 });
u(film, 'uFilm', { label: 'thickness', min: 0, max: 8 });
u(film, 'uBands', { label: 'bands', min: 0, max: 6 });
u(film, 'uHueShift', { label: 'hue shift', min: 0, max: 1 });
u(film, 'uHueSpeed', { label: 'hue speed', min: 0, max: 0.5 });
u(film, 'uSaturation', { label: 'saturation', min: 0, max: 1 });
const shine = tHolo.addFolder({ title: 'Shine' });
u(shine, 'uFresnel', { label: 'fresnel', min: 0.5, max: 6 });
u(shine, 'uSpecular', { label: 'specular', min: 0, max: 4 });
u(shine, 'uSparkle', { label: 'sparkle', min: 0, max: 1 });
u(shine, 'uSparkleSize', { label: 'sparkle grid', min: 40, max: 600, step: 1 });
const print = tHolo.addFolder({ title: 'Print' });
u(print, 'uMapMix', { label: 'image mix', min: 0, max: 1 });
u(print, 'uBase', { label: 'base', color: { type: 'float' } });
print.addButton({ title: 'Load image…' }).on('click', () => picker.click());

tScene.addBinding(params, 'background').on('change', (e) => scene.background.set(e.value));
tScene.addBinding(params, 'spin', { min: 0, max: 1 });
u(tScene, 'uLightDir', { label: 'light', x: { min: -1, max: 1 }, y: { min: -1, max: 1 }, z: { min: -1, max: 1 } });

pane.addButton({ title: 'Copy config' }).on('click', async (e) => {
  const cfg = { params, uniforms: Object.fromEntries(Object.entries(uniforms).filter(([k]) => !['uTime', 'uMap'].includes(k)).map(([k, v]) => [k, v.value.isColor ? '#' + v.value.getHexString() : v.value])) };
  await navigator.clipboard?.writeText(JSON.stringify(cfg, null, 2)).catch(() => {});
  e.target.title = 'Copied ✓';
  setTimeout(() => (e.target.title = 'Copy config'), 1200);
});

scene.background = new THREE.Color(params.background);

// ── loop ─────────────────────────────────────────────────────────────────
const clock = new THREE.Clock();
let acc = 0;
const STEP = 1 / 60;
renderer.setAnimationLoop(() => {
  fps.begin();
  const dt = Math.min(clock.getDelta(), 0.05), t = clock.elapsedTime;
  for (acc += dt; acc >= STEP; acc -= STEP) cloth.step(params, t, STEP); // fixed step keeps the sim stable
  uniforms.uTime.value = t;
  mesh.rotation.y = Math.sin(t * 0.3) * params.spin;
  renderer.render(scene, camera);
  fps.end();
});

addEventListener('resize', () => {
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(innerWidth, innerHeight);
});
