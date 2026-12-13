// GLSL for the hero stage. Values match the reference so the frames line up pixel for pixel.

// full-screen quad
export const quadVert = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }";
export const meshVert = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }";

// background: violet vignette with two glows, the flat 12-column grid, and (ambient mode) the grid folded into a corridor
export const bgFrag = `
uniform vec2 uRes; uniform vec2 uPar; uniform float uGridA; uniform float uCol; uniform float uMargin;
uniform float uDepth; uniform float uTravel; uniform vec2 uLook; uniform float uDirect; uniform float uTime;
varying vec2 vUv;
float hh(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 p = vUv; float asp = uRes.x / uRes.y;
  vec3 glow = vec3(0.118, 0.118, 0.122);
  vec3 mid  = vec3(0.064, 0.064, 0.067);
  vec3 edge = vec3(0.046, 0.046, 0.048);
  vec2 q = p - vec2(0.30, 0.72); q.x *= asp; float g = exp(-dot(q, q) * 2.4);
  vec2 q2 = p - vec2(0.88, 0.12); q2.x *= asp; float g2 = exp(-dot(q2, q2) * 4.0);
  vec2 v = p - 0.5; v.x *= asp * 0.62; float vig = smoothstep(0.25, 0.95, length(v));
  vec3 col = mix(mid, edge, vig);
  col = mix(col, glow, clamp(g * 0.92 + g2 * 0.16, 0.0, 1.0));
  vec2 px = vec2(p.x, 1.0 - p.y) * uRes + uPar;
  float dx = abs(fract((px.x - uMargin) / uCol + 0.5) - 0.5) * uCol;
  float dy = abs(fract((px.y - uMargin) / uCol + 0.5) - 0.5) * uCol;
  float l = max(1.0 - smoothstep(0.0, 1.2, dx), 1.0 - smoothstep(0.0, 1.2, dy));
  vec3 flatc = col + vec3(0.93, 0.93, 0.93) * l * uGridA;
  vec3 deep = mix(edge, mid, 0.55);
  if (uDepth > 0.001) {
    vec2 sp = (p - 0.5 - uLook) * vec2(asp, 1.0);
    vec3 rd = normalize(vec3(sp * 1.2, -1.0));
    float ay = abs(rd.y);
    float t = 1.0 / max(ay, 1e-3);
    vec3 hp = rd * t;
    vec2 gg = vec2(hp.x, hp.z - uTravel) * 1.5;
    vec2 fw = max(fwidth(gg), vec2(1e-4));
    vec2 gl = abs(fract(gg + 0.5) - 0.5) / fw;
    float ln = 1.0 - min(min(gl.x, gl.y), 1.0);
    float fog = exp(-t * 0.17) * smoothstep(0.0, 0.07, ay);
    float side = rd.y < 0.0 ? 1.0 : 0.5;
    deep += vec3(0.74, 0.74, 0.76) * ln * fog * side * 0.24;
    vec2 c = (p - 0.5 - uLook) * vec2(asp, 1.0);
    deep += glow * 0.55 * exp(-dot(c, c) * 2.6);
  }
  vec3 outc = mix(flatc, deep, uDepth);
  if (uDirect > 0.5) outc += (hh(p * uRes + floor(uTime * 30.0)) - 0.5) * 0.026;
  gl_FragColor = vec4(outc, 1.0);
#ifdef MASK_IN_ALPHA
  if (uDirect < 0.5) gl_FragColor.a = 0.0;
#endif
}`;

// silhouette from a signed-distance texture; past the picture's cut edges the shoulders and torso carry on
export const silFrag = `
uniform sampler2D uSdf; uniform vec3 uColor; uniform float uSoft; uniform float uA; uniform float uMask;
varying vec2 vUv;
void main(){
  // below the picture the torso keeps flaring at the slope of its sides (about the body's centre, x 0.55)
  float x = 0.55 + (vUv.x - 0.55) / (1.0 + max(0.06 - vUv.y, 0.0) * 0.6);
  float ex = max(0.07 - x, 0.0) + max(x - 0.93, 0.0);
  vec2 uv = vec2(clamp(x, 0.07, 0.93), max(vUv.y + ex * 0.85 + ex * ex * 2.6, 0.06));
  float d = texture2D(uSdf, uv).r;
  float a = smoothstep(0.5 - uSoft, 0.5 + uSoft, d) * uA;
  if (a < 0.02) discard;
  if (uMask > 0.5) gl_FragColor = vec4(vec3(a), 1.0);
  else gl_FragColor = vec4(uColor, a);
}`;

// ring tiles: one atlas of 6×2 cells, instanced
export const tileVert = `
attribute float aCell; attribute float aAlpha;
varying vec2 vUv; varying float vA;
void main(){
  float c = mod(aCell, 6.0); float r = floor(aCell / 6.0);
  vUv = vec2((c + uv.x) / 6.0, 1.0 - (r + (1.0 - uv.y)) / 2.0);
  vA = aAlpha;
  gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
}`;
export const tileFrag = `
uniform sampler2D uAtlas; uniform float uA; uniform float uMaskMode; uniform vec2 uCut;
varying vec2 vUv; varying float vA;
float bayer2(vec2 a){ a = floor(a); return fract(dot(a, vec2(0.5, a.y * 0.75))); }
float bayer4(vec2 a){ return bayer2(0.5 * a) * 0.25 + bayer2(a); }
void main(){
  vec4 t = texture2D(uAtlas, vUv, -0.9);
  float a = t.a * vA * uA;
  if (a < 0.01) discard;
  float keep = 1.0 - smoothstep(uCut.x, uCut.y, gl_FragCoord.y);
  if (keep < 0.999 && keep <= bayer4(gl_FragCoord.xy)) discard;
  if (uMaskMode > 0.5) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  gl_FragColor = vec4(t.rgb, a);
#ifdef MASK_IN_ALPHA
  gl_FragColor.a = 0.0;
#endif
}`;

// floor grid (scroll scene)
export const floorVert =
  "varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }";
export const floorFrag = `
uniform float uA; uniform vec3 uCam;
varying vec3 vW;
void main(){
  vec2 g = vW.xz / 0.135;
  vec2 f = abs(fract(g + 0.5) - 0.5) / fwidth(g);
  float l = 1.0 - min(min(f.x, f.y), 1.0);
  float dist = length(vW.xz - uCam.xz);
  float fade = exp(-dist * 0.42);
  float horizon = smoothstep(9.0, 2.5, dist);
  float a = l * 0.3 * fade * horizon * uA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vec3(0.75, 0.75, 0.77), a);
}`;

// final composite: glitch bands, type inverted against the silhouette mask, the circular wipe to the light side, grain.
// While it glitches, the colour portrait the silhouette was cut from shows through it, in the shifted bands and on some
// whole frames, with its colour channels pulled apart.
export const compFrag = `
uniform sampler2D tScene; uniform sampler2D tMask; uniform sampler2D tType;
uniform sampler2D tPhoto; uniform float uPhotoOn; uniform vec4 uPhotoRect;
uniform float uInvert; uniform float uGlitch; uniform float uTime; uniform vec2 uRes; uniform float uFade; uniform vec2 uTypeShift;
uniform vec3 cCanvas; uniform vec3 cInk; uniform vec3 cLav; uniform vec3 uWipe; uniform float uRing;
varying vec2 vUv;
float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void main(){
  vec2 uv = vUv;
  float fr = floor(uTime * 30.0);
  float on = 0.0;
  if (uGlitch > 0.001) {
    float band = floor(uv.y * 16.0 + h(vec2(fr, 1.0)) * 3.0);
    float r = h(vec2(band, fr));
    on = step(1.0 - 0.6 * uGlitch, r);
    uv.x += on * (h(vec2(band + 7.0, fr)) - 0.5) * 0.18 * uGlitch;
  }
#ifdef MASK_IN_ALPHA
  vec4 sc = texture2D(tScene, uv);
  vec3 col = sc.rgb;
  float m = sc.a;
#else
  vec3 col = texture2D(tScene, uv).rgb;
  float m = texture2D(tMask, uv).r;
#endif
#ifdef TYPE_TOP_DOWN
  vec4 t = texture2D(tType, vec2(uv.x - uTypeShift.x, 1.0 - (uv.y - uTypeShift.y)));
  float acc = step(0.12 * t.a, t.b - t.g);
#else
  vec4 t = texture2D(tType, uv - uTypeShift);
  float acc = step(0.12, t.b - t.g);
#endif
  float L = dot(col, vec3(0.299, 0.587, 0.114));
  float d = distance(vUv * uRes, uWipe.xy);
  float iv = max(uInvert, 1.0 - smoothstep(uWipe.z - 1.5, uWipe.z + 1.5, d));
  vec3 inv = mix(cCanvas, cInk, smoothstep(0.02, 0.88, L));
  col = mix(col, inv, iv);
  float w = 0.0;
  if (uPhotoOn > 0.5 && uGlitch > 0.001) {
    // silhouette picture fractions → portrait uv (the map the bust build printed; tools/build_bust.py, kept locally)
    vec2 p = uv * uRes;
    vec2 f = vec2((p.x - uPhotoRect.x) / uPhotoRect.z, (uPhotoRect.y - p.y) / uPhotoRect.w);
    vec2 q = vec2(f.x * 1.00501 - 0.06784, 1.0 - (f.y * 0.80512 + 0.15772));
    float inb = step(0.0, q.x) * step(q.x, 1.0) * step(0.0, q.y) * step(q.y, 1.0);
    float sp = 0.006 + 0.012 * h(vec2(fr, 9.0));
    vec3 ph = vec3(texture2D(tPhoto, q + vec2(sp, 0.0)).r, texture2D(tPhoto, q).g, texture2D(tPhoto, q - vec2(sp, 0.0)).b);
    float flash = step(0.5, h(vec2(fr, 5.0)));
    w = max(on, flash) * inb * smoothstep(0.3, 0.7, m) * (1.0 - iv);
    col = mix(col, ph, w);
  }
  m *= 1.0 - w; // over the portrait the type reads light, as on the dark side
  vec3 tA = mix(cCanvas, cInk, m);
  vec3 tB = mix(cInk, cCanvas, m);
  vec3 tc = mix(tA, tB, iv);
  tc = mix(tc, cLav, acc);
  col = mix(col, tc, t.a);
  float ring = uWipe.z > 0.5 ? (1.0 - smoothstep(uRing * 0.5, uRing * 0.5 + 1.5, abs(d - uWipe.z))) : 0.0;
  col = mix(col, cLav, ring * (1.0 - uInvert));
  col += (h(uv * uRes + fr) - 0.5) * 0.028;
  col *= uFade;
  gl_FragColor = vec4(col, 1.0);
}`;
