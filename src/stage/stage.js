// The hero stage: a three.js scene (background, silhouette, a ring of AI-tool tiles, a floor) rendered to a target,
// a mask pass of the silhouette, and a composite pass that lays the type layer over both.
import * as THREE from "three";
import { env, clamp, view, scrollVelocity, scrollingRecently, pick } from "../core.js";
import { sound } from "../sound.js";
import { TypeLayer } from "./type-layer.js";
import * as S from "./shaders.js";
import {
  siClaude, siOpenjdk, siSpringboot, siTypescript, siReact, siFigma, siKotlin, siNodedotjs, siThreedotjs, siGsap, siPostgresql, siDocker,
} from "simple-icons";

THREE.ColorManagement.enabled = false;

// silhouette image proportions (its source frame is 2418×2402) and where the head sits in it
const SIL_ASPECT = 2418 / 2402, SIL_TOP_PAD = 0.0504, SIL_LEFT_PAD = 0.0496, SIL_BODY = 0.8335;
const RING_CX = 0.578, RING_CY = 0.3;
const FOV = 30;
const CAM_Z = 0.5 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));

// the ring: the tools and stacks Célio works with (marks from Simple Icons, CC0; Java uses the OpenJDK mark).
// The atlas holds 6×2 cells, so at most 12.
const RING = [
  ["Claude", siClaude], ["Java", siOpenjdk], ["Spring Boot", siSpringboot], ["TypeScript", siTypescript],
  ["React", siReact], ["Figma", siFigma], ["Kotlin", siKotlin], ["Node.js", siNodedotjs],
  ["Three.js", siThreedotjs], ["GSAP", siGsap], ["PostgreSQL", siPostgresql], ["Docker", siDocker],
];
export const TOOLS = RING.map(([name]) => name);
const COLS = 6;

function toolMark(name) {
  const icon = RING.find(([n]) => n === name)?.[1];
  return icon ? { d: icon.path, evenodd: false, vb: 24, vbh: 24 } : null;
}

const lerpBox = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, top: a.top + (b.top - a.top) * k, h: a.h + (b.h - a.h) * k });
const color = (c) => new THREE.Color(c);

export class Stage {
  constructor(canvas, initial) {
    this.type = new TypeLayer();
    this.camera = new THREE.PerspectiveCamera(FOV, 1, 0.01, 60);
    this.scene = new THREE.Scene();
    this.maskScene = new THREE.Scene();
    this.comp = new THREE.Scene();
    this.compCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.N = TOOLS.length;
    this.W = this.H = this.HR = 1;
    this.dpr = 1;
    this.quality = 1;
    this.perf = { t: 0, n: 0, min: 1, good: 0, upAt: -1e9, ceil: 2 };
    this.sceneDpr = 0;
    this.navB = 0;
    this.fold = env.touch; // phones: mask rides in the scene target's alpha
    this.typeSrc = null;
    this.typeBox = new THREE.Box2();
    this.typeA = new THREE.Vector2();
    this.typeB = new THREE.Vector2();
    this.active = false;
    this.ready = false;
    this.time = 0;
    this.angle = 0;
    this.angVel = 0;
    this.wheelV = 0;
    this.invert = 0;
    this.glitchUntil = 0;
    this.glitchAmp = 0;
    this.frontTool = 0;
    this.onFrontTool = null;
    this.mouse = { x: 0, y: 0, sx: 0, sy: 0 };
    this.mode = "scene";
    this.depth = { v: 0 };
    this.typeShift = 0;
    this.lastY = -1;
    this.lastMx = 9;
    this.lastMy = 9;
    this.forceFrames = 2;
    this.tmpM = new THREE.Matrix4();
    this.tmpQ = new THREE.Quaternion();
    this.tmpQ2 = new THREE.Quaternion();
    this.tmpV = new THREE.Vector3();
    this.tmpV2 = new THREE.Vector3();
    this.tmpS = new THREE.Vector3();
    this.ringQ = new THREE.Quaternion();
    this.ringE = new THREE.Euler();
    this.axisY = new THREE.Vector3(0, 1, 0);
    this.camRight = new THREE.Vector3();
    this.hovered = -1;
    this.hov = new Float32Array(16);
    this.spin = new Float32Array(16);
    this.ptr = { x: -1, y: -1, in: false, t: 0 };
    this.wipe = { x: 0, y: 0, r: 0 };
    this.canvas = canvas;
    this.cur = structuredClone(initial);
    this.tgt = structuredClone(initial);
  }

  async init() {
    const r = new THREE.WebGLRenderer({ canvas: this.canvas, antialias: false, alpha: false, powerPreference: "high-performance", stencil: false, depth: !env.touch });
    r.setClearColor(0, 1);
    r.autoClear = true;
    this.renderer = r;
    const root = document.documentElement;
    this.canvas.addEventListener("webglcontextlost", () => {
      this.ready = false;
      root.classList.remove("stage-ready");
      root.classList.add("no-webgl");
    });
    this.canvas.addEventListener("webglcontextrestored", () => {
      this.ready = true;
      this.invalidate(3);
      root.classList.remove("no-webgl");
      root.classList.add("stage-ready");
    });

    const sdf = await new THREE.TextureLoader().loadAsync("/stage/sil-sdf.png");
    sdf.minFilter = sdf.magFilter = THREE.LinearFilter;
    sdf.generateMipmaps = false;
    sdf.wrapS = sdf.wrapT = THREE.ClampToEdgeWrapping;

    this.bgMat = new THREE.ShaderMaterial({
      vertexShader: S.quadVert, fragmentShader: S.bgFrag, depthTest: false, depthWrite: false,
      uniforms: {
        uRes: { value: new THREE.Vector2() }, uPar: { value: new THREE.Vector2() }, uGridA: { value: 0.05 }, uCol: { value: 100 },
        uMargin: { value: 50 }, uDepth: { value: 0 }, uTravel: { value: 0 }, uLook: { value: new THREE.Vector2() },
        uDirect: { value: 0 }, uTime: { value: 0 },
      },
    });
    if (this.fold) this.bgMat.defines.MASK_IN_ALPHA = "";
    const keepAlpha = { blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
    const bg = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.bgMat);
    bg.frustumCulled = false;
    bg.renderOrder = -10;
    this.scene.add(bg);

    this.floorMat = new THREE.ShaderMaterial({ vertexShader: S.floorVert, fragmentShader: S.floorFrag, transparent: true, depthWrite: false, uniforms: { uA: { value: 0 }, uCam: { value: new THREE.Vector3() } } });
    if (this.fold) Object.assign(this.floorMat, keepAlpha);
    this.floor = new THREE.Mesh(new THREE.PlaneGeometry(14, 14), this.floorMat);
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.position.set(0, -0.62, -3);
    this.floor.renderOrder = 0;
    this.scene.add(this.floor);

    // a plane 3× wider than the picture (and 2–3× taller), so the shader can continue the shoulders and torso
    const rows = env.touch ? 3 : 2;
    const silGeo = new THREE.PlaneGeometry(3, rows);
    silGeo.translate(0, 0.5 - rows / 2, 0);
    const uv = silGeo.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 3 - 1), uv.setY(i, uv.getY(i) * rows - (rows - 1));
    uv.needsUpdate = true;
    this.silMat = new THREE.ShaderMaterial({
      vertexShader: S.meshVert, fragmentShader: S.silFrag, transparent: true, depthWrite: true,
      uniforms: { uSdf: { value: sdf }, uColor: { value: color("#e6e6e6") }, uSoft: { value: 0.035 }, uA: { value: 1 }, uMask: { value: 0 } },
    });
    this.sil = new THREE.Mesh(silGeo, this.silMat);
    this.sil.renderOrder = 2;
    this.scene.add(this.sil);
    this.silMaskMat = this.silMat.clone();
    this.silMaskMat.uniforms.uSdf.value = sdf;
    this.silMaskMat.uniforms.uMask.value = 1;
    this.silMaskMat.transparent = false;
    this.silMaskMat.blending = THREE.NoBlending;
    if (this.fold) Object.assign(this.silMat, keepAlpha, { blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.ZeroFactor });
    this.silMask = new THREE.Mesh(silGeo, this.silMaskMat);
    this.silMask.renderOrder = 2;
    this.maskScene.add(this.silMask);

    const atlas = this.makeAtlas();
    const tileGeo = new THREE.PlaneGeometry(1, 1);
    const cells = new Float32Array(this.N), alphas = new Float32Array(this.N).fill(1);
    for (let i = 0; i < this.N; i++) cells[i] = i % TOOLS.length;
    tileGeo.setAttribute("aCell", new THREE.InstancedBufferAttribute(cells, 1));
    tileGeo.setAttribute("aAlpha", new THREE.InstancedBufferAttribute(alphas, 1));
    this.tileMat = new THREE.ShaderMaterial({
      vertexShader: S.tileVert, fragmentShader: S.tileFrag, transparent: false, side: THREE.DoubleSide,
      uniforms: { uAtlas: { value: atlas }, uA: { value: 1 }, uMaskMode: { value: 0 }, uCut: { value: new THREE.Vector2(1e5, 100001) } },
    });
    this.tiles = new THREE.InstancedMesh(tileGeo, this.tileMat, this.N);
    this.tiles.frustumCulled = false;
    this.tiles.renderOrder = 1;
    this.scene.add(this.tiles);
    this.tileMaskMat = this.tileMat.clone();
    this.tileMaskMat.uniforms.uAtlas.value = atlas;
    this.tileMaskMat.uniforms.uMaskMode.value = 1;
    this.tilesMask = new THREE.InstancedMesh(tileGeo, this.tileMaskMat, this.N);
    this.tilesMask.instanceMatrix = this.tiles.instanceMatrix;
    this.tilesMask.frustumCulled = false;
    this.tilesMask.renderOrder = 1;
    this.maskScene.add(this.tilesMask);

    // motion ghosts: two faint copies trailing each tile while the ring spins fast
    const ghostGeo = new THREE.PlaneGeometry(1, 1);
    const gc = new Float32Array(this.N * 2), ga = new Float32Array(this.N * 2);
    for (let i = 0; i < this.N * 2; i++) (gc[i] = (i >> 1) % TOOLS.length), (ga[i] = i & 1 ? 0.12 : 0.28);
    ghostGeo.setAttribute("aCell", new THREE.InstancedBufferAttribute(gc, 1));
    ghostGeo.setAttribute("aAlpha", new THREE.InstancedBufferAttribute(ga, 1));
    this.ghostMat = this.tileMat.clone();
    this.ghostMat.uniforms.uAtlas.value = atlas;
    this.ghostMat.transparent = true;
    this.ghostMat.depthWrite = false;
    if (this.fold) Object.assign(this.ghostMat, keepAlpha), (this.tileMat.defines.MASK_IN_ALPHA = "");
    this.ghosts = new THREE.InstancedMesh(ghostGeo, this.ghostMat, this.N * 2);
    this.ghosts.frustumCulled = false;
    this.ghosts.renderOrder = 3;
    this.scene.add(this.ghosts);

    this.typeTex = new THREE.CanvasTexture(this.type.canvas);
    this.typeTex.minFilter = this.typeTex.magFilter = THREE.LinearFilter;
    this.typeTex.generateMipmaps = false;
    if (env.touch) {
      this.typeTex.flipY = false;
      this.typeTex.premultiplyAlpha = true;
      this.typeSrc = new THREE.CanvasTexture(this.type.canvas);
      this.type.partial = true;
    }
    this.compMat = new THREE.ShaderMaterial({
      vertexShader: S.quadVert, fragmentShader: S.compFrag, depthTest: false, depthWrite: false,
      uniforms: {
        tScene: { value: null }, tMask: { value: null }, tType: { value: this.typeTex }, uInvert: { value: 0 }, uGlitch: { value: 0 },
        uTime: { value: 0 }, uRes: { value: new THREE.Vector2() }, uFade: { value: 1 }, uTypeShift: { value: new THREE.Vector2() },
        uWipe: { value: new THREE.Vector3() }, uRing: { value: 3 },
        cCanvas: { value: color("#ededed") }, cInk: { value: color("#0b0b0b") }, cLav: { value: color("#a3a3a3") },
        tPhoto: { value: null }, uPhotoOn: { value: 0 }, uPhotoRect: { value: new THREE.Vector4() },
      },
    });
    // the colour portrait the silhouette was cut from, shown through it while it glitches (loaded after the stage is up)
    new THREE.TextureLoader().loadAsync(env.touch ? "/stage/portrait-sm.webp" : "/stage/portrait.webp").then((t) => {
      t.minFilter = t.magFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.colorSpace = THREE.NoColorSpace;
      this.compMat.uniforms.tPhoto.value = t;
      this.compMat.uniforms.uPhotoOn.value = 1;
    }, () => {});
    if (this.fold) this.compMat.defines.MASK_IN_ALPHA = "";
    if (env.touch) this.compMat.defines.TYPE_TOP_DOWN = "";
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.compMat);
    quad.frustumCulled = false;
    this.comp.add(quad);
    this.camera.position.set(0, 0, CAM_Z);

    addEventListener("pointermove", (e) => {
      this.mouse.x = (e.clientX / innerWidth) * 2 - 1;
      this.mouse.y = (e.clientY / innerHeight) * 2 - 1;
      if (e.pointerType === "mouse" || e.pointerType === "pen") Object.assign(this.ptr, { x: e.clientX, y: e.clientY, in: true, t: performance.now() });
    }, { passive: true });
    document.documentElement.addEventListener("pointerleave", () => (this.ptr.in = false));
    addEventListener("blur", () => (this.ptr.in = false));
    if (env.finePointer && !env.reduced)
      addEventListener("wheel", (e) => {
        if (this.mode !== "scene" || !this.active) return;
        const dy = e.deltaMode === 1 ? e.deltaY * 32 : e.deltaMode === 2 ? e.deltaY * innerHeight : e.deltaY;
        this.wheelV = clamp(this.wheelV + clamp(dy, -200, 200) * 0.0105, -9, 9);
      }, { passive: true });
    addEventListener("click", () => {
      if (this.hovered < 0 || pick.domBusy || this.spin[this.hovered] > 0) return;
      this.spin[this.hovered] = 1e-4;
      sound.ui("click", this.ptr.x / Math.max(1, innerWidth));
    });
    this.resize();
    this.ready = !r.getContext().isContextLost();
  }

  makeAtlas() {
    const cell = 256, k = 2;
    const cv = document.createElement("canvas");
    cv.width = cell * COLS * k;
    cv.height = cell * 2 * k;
    const c = cv.getContext("2d");
    c.setTransform(k, 0, 0, k, 0, 0);
    TOOLS.forEach((name, i) => {
      const x = (i % COLS) * cell, y = Math.floor(i / COLS) * cell;
      c.fillStyle = "#121212";
      c.fillRect(x, y, cell, cell);
      c.strokeStyle = "rgba(237, 237, 237,.22)";
      c.lineWidth = 3;
      c.strokeRect(x + 1.5, y + 1.5, cell - 3, cell - 3);
      c.fillStyle = "rgba(237, 237, 237,.42)";
      c.font = '500 17px "JetBrains Mono", monospace';
      const n = String(i + 1).padStart(2, "0");
      c.fillText(`FIG. ${n}`, x + 20, y + 34);
      c.fillText(`T/${n}`, x + cell - 66, y + cell - 20);
      const mark = toolMark(name);
      if (mark) {
        const vw = mark.vb || 24, vh = mark.vbh || vw, s = 96 / Math.max(vw, vh);
        c.save();
        c.translate(x + cell / 2 - (vw * s) / 2, y + cell / 2 - (vh * s) / 2 - 26);
        c.scale(s, s);
        c.fillStyle = "#ededed";
        c.fill(new Path2D(mark.d), mark.evenodd ? "evenodd" : "nonzero");
        c.restore();
      }
      c.fillStyle = "#ededed";
      let size = mark ? 32 : 46;
      for (c.font = `900 ${size}px Satoshi, Arial, sans-serif`; c.measureText(name).width > cell - 44 && size > 18; ) size -= 2, (c.font = `900 ${size}px Satoshi, Arial, sans-serif`);
      c.textAlign = "center";
      c.fillText(name, x + cell / 2, mark ? y + cell / 2 + 66 : y + cell / 2 + size * 0.34);
      c.textAlign = "left";
      c.fillStyle = "#a3a3a3";
      c.fillRect(x + cell - 26, y + 18, 9, 9);
    });
    const tex = new THREE.CanvasTexture(cv);
    tex.anisotropy = Math.min(8, this.renderer?.capabilities.getMaxAnisotropy() || 4);
    tex.colorSpace = THREE.NoColorSpace;
    return tex;
  }

  viewport() {
    if (!env.touch) return { w: innerWidth, h: innerHeight, hr: innerHeight };
    let p = this.vhProbe;
    if (!p) {
      p = this.vhProbe = document.createElement("div");
      p.setAttribute("aria-hidden", "true");
      p.style.cssText = "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none";
      document.body.appendChild(p);
    }
    const measure = (...hs) => (hs.forEach((h) => (p.style.height = h)), p.offsetHeight);
    const hr = Math.max(measure("100vh", "100lvh"), innerHeight);
    const h = Math.min(CSS.supports?.("height", "100svh") ? measure("100svh") : document.documentElement.clientHeight, hr);
    return { w: innerWidth, h, hr };
  }
  viewportKey() {
    const v = this.viewport();
    return `${v.w}x${v.h}x${v.hr}`;
  }
  resize() {
    if (!this.renderer) return;
    const v = this.viewport();
    this.W = v.w;
    this.H = v.h;
    this.HR = v.hr;
    this.camera.aspect = v.w / v.h;
    if (env.touch) v.hr !== v.h ? this.camera.setViewOffset(v.w, v.h, 0, 0, v.w, v.hr) : this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
    const nav = document.querySelector(".nav");
    this.navB = nav ? nav.offsetTop + nav.offsetHeight : 0;
    this.applyCanvas(this.targetDpr());
    this.ensureTargets(true);
    this.invalidate(3);
  }
  applyCanvas(dpr) {
    const w = this.W, h = this.HR;
    this.dpr = dpr;
    this.renderer.setDrawingBufferSize(w, h, dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;
    this.bgMat.uniforms.uRes.value.set(Math.round(w * dpr), Math.round(h * dpr));
    const small = w <= 760;
    this.bgMat.uniforms.uCol.value = (small ? (w - 32) / 4 : w * 0.075) * dpr;
    this.bgMat.uniforms.uMargin.value = (small ? 16 : w * 0.05) * dpr;
  }
  ensureTargets(force = false) {
    const dpr = this.dprFor("scene");
    if (!force && Math.abs(dpr - this.sceneDpr) < 0.001) return;
    this.sceneDpr = dpr;
    const w = this.W, h = this.HR;
    if (this.tileMat) {
      const a = (h - (this.navB + 44)) * dpr, b = (h - (this.navB + 6)) * dpr;
      this.tileMat.uniforms.uCut.value.set(a, b);
      this.tileMaskMat.uniforms.uCut.value.set(a, b);
    }
    const pw = Math.round(w * dpr), ph = Math.round(h * dpr);
    const samples = env.tier === "low" || env.touch || this.quality < 1 ? 0 : dpr > 1.25 ? 2 : 4;
    this.rtScene?.dispose();
    this.rtMask?.dispose();
    this.rtScene = new THREE.WebGLRenderTarget(pw, ph, { samples, depthBuffer: true });
    this.rtMask = this.fold ? null : new THREE.WebGLRenderTarget(pw, ph, { depthBuffer: true });
    this.compMat.uniforms.tScene.value = this.rtScene.texture;
    this.compMat.uniforms.tMask.value = this.rtMask?.texture ?? null;
    this.compMat.uniforms.uRes.value.set(pw, ph);
    this.type.resize(w, h, dpr);
    if (this.typeTex) this.typeTex.dispose(), (this.typeTex.needsUpdate = true);
  }
  dprFor(mode) {
    const base = Math.max(0.6, env.pixelRatio() * this.quality);
    if (mode === "ambient") return Math.min(base, 1);
    const px = env.touch ? this.W * this.HR : innerWidth * innerHeight;
    const cap = Math.sqrt(4.2e6 / Math.max(1, px));
    return Math.max(0.6, Math.min(base, Math.max(1, cap)));
  }
  targetDpr() {
    return this.dprFor(this.mode);
  }
  prepare(mode) {
    if (!this.ready || !env.touch) return;
    const d = this.dprFor(mode);
    if (Math.abs(d - this.dpr) > 0.001) this.applyCanvas(d);
    if (mode === "scene") {
      this.ensureTargets();
      this.renderer.initRenderTarget(this.rtScene);
      if (this.type.draw()) this.typeTex.needsUpdate = true;
      this.renderer.initTexture(this.typeTex);
    }
  }
  // drop render quality when frames run long, raise it back when they are fast again
  govern(dt) {
    const p = this.perf;
    if (dt >= 0.05) return;
    p.t += dt;
    p.min = Math.min(p.min, dt);
    if (++p.n < 60) return;
    const avg = p.t / p.n, best = Math.max(1 / 125, p.min), slow = Math.max(0.0192, best * 1.15);
    p.t = 0; p.n = 0; p.min = 1;
    const floor = env.touch ? 0.7 : 0.6;
    if (avg > slow && this.quality > floor + 0.01) {
      if (performance.now() - p.upAt < 6000) p.ceil = this.quality;
      this.quality = Math.max(floor, this.quality - 0.15);
      p.good = 0;
      this.resize();
      return;
    }
    const up = Math.min(1, this.quality + 0.15);
    if (this.quality < 1 && avg < best * 1.04 && up < p.ceil - 0.01) {
      if (++p.good >= 4) (p.good = 0), (this.quality = up), (p.upAt = performance.now()), this.resize();
    } else p.good = 0;
  }
  to(state, snap = false) {
    Object.assign(this.tgt, structuredClone(state));
    if (snap) Object.assign(this.cur, structuredClone(state));
  }
  glitch(dur = 0.18, amp = 1) {
    this.glitchUntil = this.time + dur;
    this.glitchAmp = amp;
  }
  setInvert(v) {
    this.invert = v;
  }
  setWipe(x, y, r) {
    Object.assign(this.wipe, { x, y, r });
  }
  setMode(mode, depth, dur = 0.8) {
    this.mode = mode;
    const d = this.targetDpr();
    if (Math.abs(d - this.dpr) > 0.01) env.touch ? (this.applyCanvas(d), mode === "scene" && this.ensureTargets()) : this.resize();
    const to = depth ?? (mode === "ambient" ? 1 : 0);
    this.forceFrames = Math.max(this.forceFrames, Math.ceil(dur * 60) + 2);
    if (env.reduced || dur <= 0) return void (this.depth.v = to);
    const from = this.depth.v, t0 = performance.now();
    const step = () => {
      const k = Math.min(1, (performance.now() - t0) / (dur * 1000));
      const e = k < 0.5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
      this.depth.v = from + (to - from) * e;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  invalidate(n = 2) {
    this.forceFrames = Math.max(this.forceFrames, n);
  }
  setActive(on) {
    if (on === this.active) return;
    this.active = on;
    this.canvas.classList.toggle("is-on", on);
    if (!on) this.setPick(-1, null);
  }
  setPick(i, rect) {
    pick.rect = rect;
    if (i !== this.hovered) (this.hovered = i), pick.onChange?.();
  }
  // a point given as fractions of the silhouette picture, projected to screen pixels
  silPoint(fx, fy, box = this.cur.sil) {
    const pl = this.placement(box);
    this.tmpV.set(pl.left + fx * pl.planeW, pl.top - fy * pl.planeH, 0).project(this.camera);
    return { x: (this.tmpV.x * 0.5 + 0.5) * this.W, y: (-this.tmpV.y * 0.5 + 0.5) * this.HR };
  }
  placement(box) {
    const asp = this.W / this.H;
    const planeH = box.h / SIL_BODY, planeW = planeH * SIL_ASPECT;
    return { planeW, planeH, top: 0.5 - box.top + SIL_TOP_PAD * planeH, left: (box.x - 0.5) * asp - SIL_LEFT_PAD * planeW };
  }

  frame(dt) {
    if (!this.ready || !this.active) return;
    this.time += dt;
    const bu = this.bgMat.uniforms;
    bu.uTravel.value = (view.y / Math.max(1, this.H)) * 1.15;
    bu.uDepth.value = this.depth.v;
    bu.uTime.value = this.time;

    if (this.mode === "ambient") {
      if (this.hovered >= 0) this.setPick(-1, null);
      const k = 1 - Math.exp(-dt * 3);
      this.mouse.sx += (this.mouse.x - this.mouse.sx) * k;
      this.mouse.sy += (this.mouse.y - this.mouse.sy) * k;
      const lx = env.touch || env.reduced ? 0 : this.mouse.sx * 0.035;
      const ly = env.touch || env.reduced ? 0 : -this.mouse.sy * 0.025;
      const y = view.y;
      if (Math.abs(y - this.lastY) < 0.5 && Math.abs(lx - this.lastMx) < 1e-4 && Math.abs(ly - this.lastMy) < 1e-4 && this.forceFrames <= 0) return;
      this.forceFrames = Math.max(0, this.forceFrames - 1);
      if (!env.touch) this.govern(dt);
      this.lastY = y; this.lastMx = lx; this.lastMy = ly;
      bu.uLook.value.set(lx, ly);
      bu.uDirect.value = 1;
      bu.uGridA.value = 0;
      this.sil.visible = this.tiles.visible = this.ghosts.visible = this.floor.visible = false;
      this.renderer.setRenderTarget(null);
      this.renderer.render(this.scene, this.camera);
      return;
    }

    bu.uDirect.value = 0;
    if (!env.touch) this.govern(dt);
    else {
      this.ensureTargets();
      if (Math.abs(this.dpr - this.sceneDpr) > 0.001) this.applyCanvas(this.sceneDpr);
    }
    this.sil.visible = true;
    bu.uLook.value.set(0, 0);

    // ease every stage value toward its target
    const cur = this.cur, tgt = this.tgt;
    const k = 1 - Math.exp(-dt * (env.reduced ? 60 : 5.5));
    cur.sil = lerpBox(cur.sil, tgt.sil, k);
    for (const key of ["silA", "ringA", "ringR", "ringSpeed", "floorA", "gridA", "dolly", "pitch", "yaw", "fade", "tile"]) cur[key] += (tgt[key] - cur[key]) * k;
    cur.ringY = (cur.ringY ?? 0) + ((tgt.ringY ?? 0) - (cur.ringY ?? 0)) * k;

    // the camera leans a little toward the pointer
    const km = 1 - Math.exp(-dt * 3);
    this.mouse.sx += (this.mouse.x - this.mouse.sx) * km;
    this.mouse.sy += (this.mouse.y - this.mouse.sy) * km;
    const mx = env.touch || env.reduced ? 0 : this.mouse.sx;
    const my = env.touch || env.reduced ? 0 : this.mouse.sy;
    const dist = CAM_Z + cur.dolly, yaw = cur.yaw + mx * 0.055, pitch = cur.pitch - my * 0.035;
    this.camera.position.set(Math.sin(yaw) * dist, Math.sin(pitch) * dist, Math.cos(yaw) * Math.cos(pitch) * dist);
    this.camera.lookAt(0, 0, 0);
    this.camera.updateMatrixWorld();

    const pl = this.placement(cur.sil);
    this.sil.scale.set(pl.planeW, pl.planeH, 1);
    this.sil.position.set(pl.left + pl.planeW / 2, pl.top - pl.planeH / 2, 0);
    this.silMask.scale.copy(this.sil.scale);
    this.silMask.position.copy(this.sil.position);
    this.silMat.uniforms.uA.value = cur.silA;
    this.silMaskMat.uniforms.uA.value = cur.silA;

    // ring spin: base speed, scroll velocity on touch, wheel kicks on desktop; nearly stops while a tile is hovered
    const scrollKick = env.finePointer ? 0 : clamp(scrollVelocity(), -120, 120);
    const slow = this.hovered >= 0 ? 0.06 : 1;
    const want = env.reduced ? 0 : (cur.ringSpeed + scrollKick * 0.045) * slow;
    this.angVel += (want - this.angVel) * (1 - Math.exp(-dt * (this.hovered >= 0 ? 9 : 2.5)));
    this.wheelV *= Math.exp(-dt * 2.4);
    if (Math.abs(this.wheelV) < 0.002) this.wheelV = 0;
    const speed = env.reduced ? 0 : this.angVel + this.wheelV * slow;
    this.angle += speed * dt;

    const cx = pl.left + RING_CX * pl.planeW;
    const cy = pl.top - RING_CY * pl.planeH + (cur.ringY ?? 0) * pl.planeH;
    const radius = cur.ringR * pl.planeW;
    this.ringE.set(0.24, 0, this.H > this.W * 1.05 ? 0.1 : 0.2);
    this.ringQ.setFromEuler(this.ringE);
    const tileSize = 0.118 * pl.planeW * cur.tile;
    let front = 0, frontZ = -1e9;
    const ringOn = cur.ringA > 0.01;
    this.tiles.visible = this.tilesMask.visible = ringOn;
    this.ghosts.visible = ringOn && Math.abs(speed) > 0.9 && !env.reduced;
    const canPick = this.ptr.in && !pick.domBusy && !env.reduced && env.finePointer && cur.ringA > 0.6;
    const recent = performance.now() - this.ptr.t < 1500;
    let hit = -1, hitZ = -1e9, hx = 0, hy = 0, hw = 0, hh = 0;
    if (ringOn) {
      this.camRight.setFromMatrixColumn(this.camera.matrixWorld, 0);
      const kh = 1 - Math.exp(-dt * 12);
      for (let i = 0; i < this.N; i++) {
        const a = this.angle + (i / this.N) * Math.PI * 2;
        this.hov[i] += ((i === this.hovered ? 1 : 0) - this.hov[i]) * kh;
        let twirl = 0;
        if (this.spin[i] > 0) {
          this.spin[i] = Math.min(1, this.spin[i] + dt / 0.8);
          twirl = (1 - Math.pow(1 - this.spin[i], 3)) * Math.PI * 2;
          if (this.spin[i] >= 1) this.spin[i] = 0;
        }
        const size = tileSize * (1 + 0.24 * this.hov[i]);
        this.placeTile(a, cx, cy, radius, size, twirl);
        this.tiles.setMatrixAt(i, this.tmpM);
        const z = this.tmpV.z;
        if (z > frontZ) (frontZ = z), (front = i);
        if (canPick && (recent || i === this.hovered) && z > radius * 0.05 && z > hitZ) {
          this.tmpV2.copy(this.tmpV).project(this.camera);
          const sx = (this.tmpV2.x * 0.5 + 0.5) * this.W, sy = (-this.tmpV2.y * 0.5 + 0.5) * this.HR;
          this.tmpV2.copy(this.camRight).multiplyScalar(size * 0.5).add(this.tmpV).project(this.camera);
          const half = Math.abs((this.tmpV2.x * 0.5 + 0.5) * this.W - sx);
          const halfW = half * Math.max(0.35, Math.abs(Math.cos(Math.cos(a) * 0.85)));
          const grow = i === this.hovered ? 1.3 : 1;
          if (Math.abs(this.ptr.x - sx) <= halfW * grow && Math.abs(this.ptr.y - sy) <= half * grow)
            (hit = i), (hitZ = z), (hx = sx - halfW), (hy = sy - half), (hw = halfW * 2), (hh = half * 2);
        }
        if (this.ghosts.visible) {
          const lag = clamp(speed * 0.022, -0.2, 0.2);
          this.placeTile(a - lag, cx, cy, radius, tileSize);
          this.ghosts.setMatrixAt(i * 2, this.tmpM);
          this.placeTile(a - lag * 2, cx, cy, radius, tileSize);
          this.ghosts.setMatrixAt(i * 2 + 1, this.tmpM);
        }
      }
      this.tiles.instanceMatrix.needsUpdate = true;
      if (this.ghosts.visible) this.ghosts.instanceMatrix.needsUpdate = true;
      this.tileMat.uniforms.uA.value = clamp(cur.ringA);
      this.ghostMat.uniforms.uA.value = clamp(cur.ringA) * clamp((Math.abs(speed) - 0.9) / 3);
      const ft = front % TOOLS.length;
      if (ft !== this.frontTool) (this.frontTool = ft), this.onFrontTool?.(ft);
    }
    this.setPick(hit, hit >= 0 ? { x: hx, y: hy, w: hw, h: hh } : null);
    this.floorMat.uniforms.uA.value = cur.floorA;
    this.floor.visible = cur.floorA > 0.01;
    this.floorMat.uniforms.uCam.value.copy(this.camera.position);
    bu.uGridA.value = cur.gridA;
    bu.uPar.value.set(mx * -6 * this.dpr, my * -4 * this.dpr);
    this.type.tickCaret(Math.floor(this.time * 1.8) % 2 === 0);
    if (this.type.draw()) {
      const rows = this.type.rows;
      if (rows && this.typeSrc) {
        this.typeBox.set(this.typeA.set(0, rows[0]), this.typeB.set(this.type.canvas.width, rows[1]));
        this.renderer.copyTextureToTexture(this.typeSrc, this.typeTex, this.typeBox, this.typeA);
      } else this.typeTex.needsUpdate = true;
    }
    const cu = this.compMat.uniforms;
    cu.uInvert.value = this.invert;
    cu.uGlitch.value = this.time < this.glitchUntil ? this.glitchAmp : 0;
    cu.uTime.value = this.time;
    cu.uFade.value = cur.fade;
    cu.uTypeShift.value.set(this.typeShift, 0);
    cu.uWipe.value.set(this.wipe.x * this.dpr, (this.HR - this.wipe.y) * this.dpr, this.wipe.r * this.dpr);
    cu.uRing.value = Math.max(2, 2.5 * this.dpr);
    if (cu.uGlitch.value > 0) {
      const a = this.silPoint(0, 0), b = this.silPoint(1, 1);
      cu.uPhotoRect.value.set(a.x * this.dpr, (this.HR - a.y) * this.dpr, (b.x - a.x) * this.dpr, (b.y - a.y) * this.dpr);
    }
    const r = this.renderer;
    r.setRenderTarget(this.rtScene);
    r.render(this.scene, this.camera);
    if (env.touch) {
      const gl = r.getContext();
      gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]);
    }
    if (this.rtMask) r.setRenderTarget(this.rtMask), r.render(this.maskScene, this.camera);
    r.setRenderTarget(null);
    r.render(this.comp, this.compCam);
  }
  placeTile(a, cx, cy, radius, size, twirl = 0) {
    this.tmpV.set(Math.cos(a) * radius, 0, Math.sin(a) * radius).applyQuaternion(this.ringQ);
    this.tmpV.x += cx;
    this.tmpV.y += cy;
    this.tmpQ.copy(this.camera.quaternion);
    this.tmpQ2.setFromAxisAngle(this.axisY, Math.cos(a) * 0.85 + twirl);
    this.tmpQ.multiply(this.tmpQ2);
    this.tmpS.set(size, size, size);
    this.tmpM.compose(this.tmpV, this.tmpQ, this.tmpS);
  }
}
