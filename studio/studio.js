// Mockup studio: a laptop and a phone built in code, their screens playing the frames captured from a project's live
// site (studio/capture.ts). Everything is a function of the loop phase t ∈ [0, 1), so a render is exact and the loop
// is seamless: the screens scroll down and back up, the devices float and the camera drifts on closed curves.
// Open /studio/?slug=pirate&w=1440&h=1066 on the dev server; studio/render.ts drives window.studio.render(t).
import * as THREE from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const q = new URLSearchParams(location.search);
const SLUG = q.get("slug") || "pirate";
const W = +q.get("w") || 1440, H = +q.get("h") || 1066;
const N = +q.get("frames") || 96;
const FROM = +q.get("from") || 0; // skip the first captured frames (a site still running its intro)
const FRAMES = `/.reanimate/studio/${SLUG}`;
const TAU = Math.PI * 2;

const canvas = document.getElementById("c");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.95;

const scene = new THREE.Scene();
scene.background = new THREE.Color("#0e0e0f");
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.55;

const camera = new THREE.PerspectiveCamera(26, W / H, 0.1, 100);

// soft light: a key from the upper left, a cool rim from behind
const key = new THREE.DirectionalLight("#ffffff", 1.6);
key.position.set(-4, 6, 5);
scene.add(key);
const rim = new THREE.DirectionalLight("#cfd6ff", 2.2);
rim.position.set(5, 3, -6);
scene.add(rim);
scene.add(new THREE.AmbientLight("#ffffff", 0.15));

// backdrop: a dark radial glow behind the devices, and a floor that fades out
function glowTexture(inner, outer) {
  const c = document.createElement("canvas");
  c.width = c.height = 512;
  const g = c.getContext("2d");
  const r = g.createRadialGradient(256, 256, 0, 256, 256, 256);
  r.addColorStop(0, inner);
  r.addColorStop(1, outer);
  g.fillStyle = r;
  g.fillRect(0, 0, 512, 512);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const glow = new THREE.Mesh(
  new THREE.PlaneGeometry(26, 26),
  new THREE.MeshBasicMaterial({ map: glowTexture("rgba(74,74,80,1)", "rgba(14,14,15,1)"), toneMapped: false }),
);
glow.position.set(0, 1.5, -6);
scene.add(glow);
// contact shadows under each device
function shadow(w, d, o = 0.55) {
  const m = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: glowTexture(`rgba(0,0,0,${o})`, "rgba(0,0,0,0)"), transparent: true, depthWrite: false }),
  );
  m.rotation.x = -Math.PI / 2;
  return m;
}

// ── materials ──
const shell = new THREE.MeshStandardMaterial({ color: "#3b3b3f", metalness: 0.85, roughness: 0.34 });
const shellDark = new THREE.MeshStandardMaterial({ color: "#141416", metalness: 0.6, roughness: 0.55 });
const black = new THREE.MeshStandardMaterial({ color: "#050505", metalness: 0.2, roughness: 0.3 });
const keyMat = new THREE.MeshStandardMaterial({ color: "#0c0c0d", metalness: 0.1, roughness: 0.7 });

// a screen: the frame image drawn into a canvas with rounded corners, so it sits inside the bezel like real glass
function screen(w, h, px, radius) {
  const c = document.createElement("canvas");
  c.width = px;
  c.height = Math.round((px * h) / w);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, toneMapped: false });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  const g = c.getContext("2d");
  const draw = (img) => {
    const r = radius * c.width;
    g.clearRect(0, 0, c.width, c.height);
    g.save();
    g.beginPath();
    g.roundRect(0, 0, c.width, c.height, r);
    g.clip();
    g.fillStyle = "#000";
    g.fillRect(0, 0, c.width, c.height);
    if (img) {
      // cover: fill the screen, keep the top of the page
      const s = Math.max(c.width / img.width, c.height / img.height);
      g.drawImage(img, (c.width - img.width * s) / 2, 0, img.width * s, img.height * s);
    }
    // glass: a faint diagonal sheen
    const sh = g.createLinearGradient(0, 0, c.width, c.height);
    sh.addColorStop(0, "rgba(255,255,255,0.07)");
    sh.addColorStop(0.45, "rgba(255,255,255,0)");
    g.fillStyle = sh;
    g.fillRect(0, 0, c.width, c.height);
    g.restore();
    tex.needsUpdate = true;
  };
  return { mesh, draw };
}

// ── laptop: base with keyboard deck and trackpad, lid opened on a hinge ──
const laptop = new THREE.Group();
const LW = 3.3, LD = 2.25, LT = 0.085;
const base = new THREE.Mesh(new RoundedBoxGeometry(LW, LT, LD, 4, 0.05), shell);
base.position.y = LT / 2;
laptop.add(base);
const deck = new THREE.Mesh(new RoundedBoxGeometry(LW * 0.86, 0.01, LD * 0.42, 2, 0.004), keyMat);
deck.position.set(0, LT + 0.002, -LD * 0.16);
laptop.add(deck);
// key grid
const keyGeo = new RoundedBoxGeometry(0.17, 0.012, 0.15, 2, 0.02);
const keys = new THREE.InstancedMesh(keyGeo, shellDark, 14 * 5);
let ki = 0;
const m4 = new THREE.Matrix4();
for (let r = 0; r < 5; r++)
  for (let c = 0; c < 14; c++) {
    m4.makeTranslation(-LW * 0.4 + c * 0.203 + 0.02, LT + 0.01, -LD * 0.33 + r * 0.19);
    keys.setMatrixAt(ki++, m4);
  }
laptop.add(keys);
const pad = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.006, 0.72, 2, 0.04), shellDark);
pad.position.set(0, LT + 0.001, LD * 0.24);
laptop.add(pad);
const lid = new THREE.Group();
lid.position.set(0, LT, -LD / 2 + 0.02);
const lidShell = new THREE.Mesh(new RoundedBoxGeometry(LW, LD * 0.98, 0.05, 4, 0.025), shell);
lidShell.position.set(0, (LD * 0.98) / 2, -0.025);
lid.add(lidShell);
const bezel = new THREE.Mesh(new RoundedBoxGeometry(LW - 0.03, LD * 0.98 - 0.03, 0.006, 2, 0.02), black);
bezel.position.set(0, (LD * 0.98) / 2, 0.003);
lid.add(bezel);
const SW = LW - 0.16, SH = SW / 1.6;
const lScreen = screen(SW, SH, 1440, 0.006);
lScreen.mesh.position.set(0, 0.07 + SH / 2, 0.0075);
lid.add(lScreen.mesh);
lid.rotation.x = -0.27; // open a little past upright
laptop.add(lid);
const lShadow = shadow(LW * 1.5, LD * 1.6, 0.7);
lShadow.position.y = 0.001;
laptop.add(lShadow);
scene.add(laptop);

// ── phone: rounded slab, black glass, the screen and a camera pill ──
const phone = new THREE.Group();
const PW = 0.82, PH = 1.72, PT = 0.085;
const body = new THREE.Mesh(new RoundedBoxGeometry(PW, PH, PT, 6, 0.12), shell);
phone.add(body);
const glass = new THREE.Mesh(new RoundedBoxGeometry(PW - 0.025, PH - 0.025, 0.004, 4, 0.11), black);
glass.position.z = PT / 2;
phone.add(glass);
const PSW = PW - 0.07, PSH = PH - 0.07;
const pScreen = screen(PSW, PSH, 780, 0.13);
pScreen.mesh.position.z = PT / 2 + 0.003;
phone.add(pScreen.mesh);
const pill = new THREE.Mesh(new RoundedBoxGeometry(0.2, 0.06, 0.004, 2, 0.03), new THREE.MeshBasicMaterial({ color: "#000" }));
pill.position.set(0, PSH / 2 - 0.07, PT / 2 + 0.005);
phone.add(pill);
const pShadow = shadow(1.3, 0.7, 0.75);
scene.add(pShadow);
scene.add(phone);

// ── frames ──
const cache = new Map();
function frame(dev, i) {
  const k = `${dev}/${i}`;
  if (!cache.has(k)) {
    if (cache.size > 12) cache.delete(cache.keys().next().value);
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
// the screens scroll down for the first half of the loop and back up for the second, resting at both ends
function frameIndex(t) {
  const hold = 0.08;
  let p = t < 0.5 ? t * 2 : 2 - t * 2;
  p = Math.min(1, Math.max(0, (p - hold) / (1 - 2 * hold)));
  p = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
  return FROM + Math.round(p * (N - 1 - FROM));
}

// ── composition: laptop three-quarter on the left, phone standing in front on the right ──
const look = new THREE.Vector3(0.35, 1.08, 0.1);
function pose(t) {
  const a = TAU * t;
  laptop.position.set(-0.45, 0, -0.25);
  laptop.rotation.y = 0.5 + Math.sin(a) * 0.015;
  phone.position.set(1.62, 0.98 + Math.sin(a) * 0.035, 0.75);
  phone.rotation.set(-0.06, -0.38 + Math.sin(a + 1.2) * 0.03, 0.03);
  pShadow.position.set(phone.position.x + 0.05, 0.001, phone.position.z + 0.05);
  pShadow.scale.setScalar(1 - Math.sin(a) * 0.06);
  // camera drifts on a small closed ellipse
  camera.position.set(1.2 + Math.cos(a) * 0.28, 2.6 + Math.sin(a) * 0.1, 9.2 + Math.sin(a) * 0.15);
  camera.lookAt(look);
}

async function render(t = 0) {
  const i = frameIndex(t);
  const [d, p] = await Promise.all([frame("desktop", i), frame("phone", i)]);
  lScreen.draw(d);
  pScreen.draw(p);
  pose(t);
  renderer.render(scene, camera);
  return i;
}

window.studio = { render, ready: render(0) };
if (q.has("play")) {
  const t0 = performance.now();
  const loop = async () => {
    await render((((performance.now() - t0) / 8000) % 1 + 1) % 1);
    requestAnimationFrame(loop);
  };
  loop();
}
