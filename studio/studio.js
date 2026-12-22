// Mockup studio: a laptop and a phone built in code, their screens playing the frames recorded from a project's live
// site (studio/capture.ts). Everything is a function of the loop phase t ∈ [0, 1), so a render is exact:
// the recording plays forward once (intro, then the scroll) and its last half second dissolves into its first frame,
// while the devices float and the camera drifts on closed curves, so the loop has no seam.
// Open /studio/?slug=pirate&play on the dev server; studio/render.ts drives window.studio.render(t).
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { RectAreaLightUniformsLib } from "three/examples/jsm/lights/RectAreaLightUniformsLib.js";
import { Reflector } from "three/examples/jsm/objects/Reflector.js";

const q = new URLSearchParams(location.search);
const SLUG = q.get("slug") || "pirate";
const W = +q.get("w") || 1440, H = +q.get("h") || 1066;
const N = +q.get("frames") || 301; // recorded frames
const SS = +q.get("ss") || 2; // supersampling
const FRAMES = `/.reanimate/studio/${SLUG}`;
const TAU = Math.PI * 2;
const WRAP = 19 / (N + 19); // share of the loop spent dissolving the last frame into the first (19 frames, as in render.ts)

const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(SS);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.AgXToneMapping;
renderer.toneMappingExposure = 1.05;
RectAreaLightUniformsLib.init();

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0c0c0d");
scene.fog = new THREE.Fog("#0c0c0d", 12, 22);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.7;

const camera = new THREE.PerspectiveCamera(24, W / H, 0.1, 100);

// studio light: a large soft key from the upper left, a cool rim behind, a dim fill
const key = new THREE.RectAreaLight("#ffffff", 3.2, 6, 4);
key.position.set(-5, 6, 5);
key.lookAt(0, 0.8, 0);
scene.add(key);
const rim = new THREE.RectAreaLight("#d6dcff", 5, 7, 2.5);
rim.position.set(4, 3.5, -5.5);
rim.lookAt(0, 0.9, 0);
scene.add(rim);
const fill = new THREE.DirectionalLight("#ffffff", 0.35);
fill.position.set(3, 2, 6);
scene.add(fill);

// backdrop glow and a dark glossy floor that reflects the devices faintly
function radial(stops) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  stops.forEach(([o, col]) => r.addColorStop(o, col));
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glow = new THREE.Mesh(
  new THREE.PlaneGeometry(30, 30),
  new THREE.MeshBasicMaterial({ map: radial([[0, "#2c2c31"], [0.55, "#131315"], [1, "#0c0c0d"]]), toneMapped: false, fog: false }),
);
glow.position.set(0.4, 2.2, -8);
scene.add(glow);
const mirror = new Reflector(new THREE.PlaneGeometry(40, 40), { textureWidth: W, textureHeight: H, color: 0x343438 });
mirror.rotation.x = -Math.PI / 2;
scene.add(mirror);
const floor = new THREE.Mesh(
  new THREE.PlaneGeometry(26, 26),
  new THREE.MeshBasicMaterial({ map: radial([[0, "rgba(14,14,16,0.82)"], [1, "rgba(12,12,13,1)"]]), transparent: true, depthWrite: false }),
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = 0.002;
scene.add(floor);
function contact(w, d, o) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: radial([[0, `rgba(0,0,0,${o})`], [0.6, `rgba(0,0,0,${o * 0.4})`], [1, "rgba(0,0,0,0)"]]), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.004;
  return m;
}

// ── devices: real MacBook Pro and iPhone models (glTF, CC-BY, credits in studio/README.md) ──
// Each model's display mesh (found by its material) gets the recorded frames as its picture.

// a screen texture: the recorded frame drawn cover-fit into a canvas; can dissolve into a second frame
function screenTexture(px, aspect, flipY, flipX) {
  const c = document.createElement("canvas");
  c.width = px;
  c.height = Math.round(px / aspect);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  tex.flipY = flipY; // depends on how each model laid out its display UVs
  if (flipX) (tex.repeat.x = -1), (tex.offset.x = 1);
  const g = c.getContext("2d");
  const avg = new THREE.Color("#ffffff");
  const probe = document.createElement("canvas").getContext("2d", { willReadFrequently: true });
  probe.canvas.width = probe.canvas.height = 1;
  const cover = (img) => {
    const s = Math.max(c.width / img.width, c.height / img.height);
    g.drawImage(img, (c.width - img.width * s) / 2, 0, img.width * s, img.height * s);
  };
  const draw = (img, next, mix) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, c.height);
    if (img) cover(img);
    if (next && mix > 0) (g.globalAlpha = mix), cover(next), (g.globalAlpha = 1);
    probe.drawImage(c, 0, 0, 1, 1);
    const d = probe.getImageData(0, 0, 1, 1).data;
    avg.setRGB(d[0] / 255, d[1] / 255, d[2] / 255, THREE.SRGBColorSpace);
    tex.needsUpdate = true;
  };
  return { tex, draw, avg };
}

const loader = new GLTFLoader();
// loads a model, scales it so `axis` measures `size`, centres it on x/z and stands it on y = 0
async function device(url, screenMaterial, axis, size, px, aspect, { flipY = false, flipX = false, tint = null } = {}) {
  const gltf = await loader.loadAsync(url);
  const model = gltf.scene;
  const box = new THREE.Box3().setFromObject(model);
  const dim = box.getSize(new THREE.Vector3());
  model.scale.setScalar(size / dim[axis]);
  box.setFromObject(model);
  const c = box.getCenter(new THREE.Vector3());
  model.position.sub(new THREE.Vector3(c.x, box.min.y, c.z));
  const screen = screenTexture(px, aspect, flipY, flipX);
  let display = null;
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = o.receiveShadow = false;
    // optional finish: darken the light metal parts (silver → space black)
    if (tint && o.material?.metalness > 0.5 && o.material.color && o.material.color.getHSL({}).l > 0.35) {
      o.material = o.material.clone();
      o.material.color.set(tint);
    }
    if (o.material?.name === screenMaterial) {
      display = o;
      o.material = new THREE.MeshBasicMaterial({ map: screen.tex, toneMapped: false });
    }
  });
  if (!display) console.warn("[studio] screen not found in", url);
  const group = new THREE.Group();
  group.add(model);
  scene.add(group);
  return { group, screen, display };
}

const [mac, iph] = await Promise.all([
  device("/.reanimate/models/macbookpro16.glb", "sfCQkHOWyrsLmor", "x", 3.4, 1440, 3456 / 2234, { flipY: true, tint: "#3a3b3f" }),
  device("/.reanimate/models/iphone15pro.glb", "ZVpJkazCvASOIpG", "y", 1.7, 780, 6.515 / 14.08, { flipY: true }),
]);
const laptop = mac.group, phone = iph.group;
const lScreen = mac.screen, pScreen = iph.screen;
// the screen lights the keyboard
const glowL = new THREE.RectAreaLight("#ffffff", 0, 3, 1.9);
scene.add(glowL);
const lShadow = contact(3.4 * 1.45, 2.4 * 1.5, 0.85);
laptop.add(lShadow);
const pShadow = contact(1.2, 0.62, 0.9);
scene.add(pShadow);

// ── recorded frames ──
const cache = new Map();
function frame(dev, i) {
  const k = `${dev}/${i}`;
  if (!cache.has(k)) {
    if (cache.size > 16) cache.delete(cache.keys().next().value);
    cache.set(
      k,
      new Promise((res) => {
        const img = new Image();
        img.onload = () => res(img);
        img.onerror = () => res(null);
        img.src = `${FRAMES}/${dev}/${String(i).padStart(4, "0")}.jpg`;
      }),
    );
  }
  return cache.get(k);
}

// ── composition: laptop three-quarter on the left, phone standing in front on the right ──
const look = new THREE.Vector3(0.02, 1.02, 0.1);
function pose(t) {
  const a = TAU * t;
  laptop.position.set(-0.5, 0, -0.3);
  laptop.rotation.y = 0.5 + Math.sin(a) * 0.012;
  phone.position.set(1.5, 0.07 + Math.sin(a) * 0.03, 0.98);
  phone.rotation.set(-0.05, Math.PI - 0.4 + Math.sin(a + 1.2) * 0.025, 0.035);
  pShadow.position.set(phone.position.x + 0.04, 0.004, phone.position.z + 0.04);
  pShadow.scale.setScalar(1 - Math.sin(a) * 0.05);
  camera.position.set(1.15 + Math.cos(a) * 0.22, 2.45 + Math.sin(a) * 0.08, 9.6 + Math.sin(a) * 0.12);
  camera.lookAt(look);
}

async function render(t = 0) {
  // the recording plays forward; over the last WRAP of the loop it dissolves into frame 0
  const i = Math.min(N - 1, Math.floor((t / (1 - WRAP)) * (N - 1)));
  const mix = t > 1 - WRAP ? (t - (1 - WRAP)) / WRAP : 0;
  const [d, p, d0, p0] = await Promise.all([frame("desktop", i), frame("phone", i), mix ? frame("desktop", 0) : null, mix ? frame("phone", 0) : null]);
  lScreen.draw(d, d0, mix);
  pScreen.draw(p, p0, mix);
  pose(t);
  if (mac.display) {
    // the screen's light sits just in front of the display, facing the keyboard
    mac.display.updateWorldMatrix(true, false);
    new THREE.Box3().setFromObject(mac.display).getCenter(glowL.position);
    glowL.lookAt(laptop.localToWorld(new THREE.Vector3(0, 0, 3)));
  }
  glowL.color.copy(lScreen.avg);
  glowL.intensity = 1.4;
  renderer.render(scene, camera);
  return i;
}

window.studio = { render, ready: render(+q.get("t") || 0) };
if (q.has("play")) {
  const t0 = performance.now(), len = (N / 30) * 1000 / (1 - WRAP);
  const loop = async () => {
    await render((((performance.now() - t0) / len) % 1 + 1) % 1);
    requestAnimationFrame(loop);
  };
  loop();
}
