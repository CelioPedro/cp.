# Prepares the About portrait for the ASCII effect: crops the photo to 4:5 around the person, separates them from a
# plain background (or takes --mask), and draws a stylised graphic portrait from it: smoothed surfaces, studio light
# from the upper left, a rim light, soft tone bands. Writes public/about/portrait.png (grey levels + alpha).
# The site turns that picture into characters at runtime (src/sections.js, asciiPortrait).
#
#   python studio/portrait.py <photo> [--mask mask.png] [--bg-tol 28] [--gamma 0.9] [--top 0.06]
#
# --mask: a ready cut-out (white = person) instead of the automatic one; --bg-tol: how far from the background colour a
# pixel must be to count as the person; --top: margin above the head, as a share of the height.
import argparse, os
import numpy as np, cv2

ap = argparse.ArgumentParser()
ap.add_argument("photo")
ap.add_argument("--mask")
ap.add_argument("--bg-tol", type=float, default=28)
ap.add_argument("--gamma", type=float, default=1.0)
ap.add_argument("--top", type=float, default=0.06)
ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "public", "about", "portrait.png"))
a = ap.parse_args()

# (np.fromfile / imencode: OpenCV on Windows cannot open paths with accents)
img = cv2.imdecode(np.fromfile(a.photo, np.uint8), cv2.IMREAD_COLOR)
H, W = img.shape[:2]

if a.mask:
    m = cv2.imdecode(np.fromfile(a.mask, np.uint8), cv2.IMREAD_GRAYSCALE)
    m = cv2.resize(m, (W, H)) > 127
else:
    # plain background: its colour is the median of the border, the person is whatever differs from it;
    # GrabCut then refines the edge (hair, shoulders)
    lab = cv2.cvtColor(img, cv2.COLOR_BGR2LAB).astype(np.float32)
    b = max(4, int(0.03 * min(H, W)))
    border = np.concatenate([lab[:b].reshape(-1, 3), lab[-b:].reshape(-1, 3), lab[:, :b].reshape(-1, 3), lab[:, -b:].reshape(-1, 3)])
    bg = np.median(border, axis=0)
    d = np.linalg.norm(lab - bg, axis=2)
    gc = np.full((H, W), cv2.GC_PR_BGD, np.uint8)
    gc[d > a.bg_tol] = cv2.GC_PR_FGD
    gc[d > a.bg_tol * 2.2] = cv2.GC_FGD
    gc[d < a.bg_tol * 0.4] = cv2.GC_BGD
    gc[:b], gc[:, :b], gc[:, -b:] = cv2.GC_BGD, cv2.GC_BGD, cv2.GC_BGD
    cv2.grabCut(img, gc, None, np.zeros((1, 65)), np.zeros((1, 65)), 5, cv2.GC_INIT_WITH_MASK)
    m = (gc == cv2.GC_FGD) | (gc == cv2.GC_PR_FGD)
    m = cv2.morphologyEx(m.astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5), np.uint8)) > 0
    n, lab_, st, _ = cv2.connectedComponentsWithStats(m.astype(np.uint8))
    if n > 1:
        m = lab_ == 1 + np.argmax(st[1:, 4])

# crop 4:5 around the person: head near the top, centred on their width
ys, xs = np.nonzero(m)
top, bot, left, right = ys.min(), ys.max(), xs.min(), xs.max()
ch = min(H, int((H - top) / (1 - a.top)))
cw = int(ch * 4 / 5)
if cw > W:
    cw = W
    ch = int(cw * 5 / 4)
cx = (left + right) // 2
x0 = int(np.clip(cx - cw // 2, 0, W - cw))
y0 = int(np.clip(top - a.top * ch, 0, H - ch))
img, m = img[y0:y0 + ch, x0:x0 + cw], m[y0:y0 + ch, x0:x0 + cw]

# ── stylise: not the photo itself but a graphic portrait drawn from it ──
# tighten the cut-out a little, so no background survives along the edge
m = cv2.erode(m.astype(np.uint8), cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (9, 9))) > 0
f = m.astype(np.float32)
hh, ww = f.shape
# 1. smooth surfaces (skin, background noise) while keeping the features: repeated edge-preserving blur
st = img
for _ in range(3):
    st = cv2.bilateralFilter(st, 11, 22, 11)
# grey from mostly red/green, which evens out skin
b_, g_, r_ = [st[:, :, k].astype(np.float32) / 255 for k in range(3)]
t = 0.48 * r_ + 0.42 * g_ + 0.10 * b_
# 2. normalise the tones inside the person
v = t[f > 0.5]
lo, hi = np.percentile(v, 3), np.percentile(v, 99)
t = np.clip((t - lo) / (hi - lo), 0, 1)
# 3. studio light from the upper left (like the hero), falling off to the lower right
yy, xx = np.mgrid[0:hh, 0:ww].astype(np.float32)
light = np.clip(1.08 - 0.4 * (xx / ww) * 0.6 - 0.4 * (yy / hh) * 0.75, 0.6, 1.0)
t = t * light
# 4. rim light along the right-hand edge of the silhouette
dist = cv2.distanceTransform((f > 0.5).astype(np.uint8), cv2.DIST_L2, 5)
rim = np.exp(-dist / (0.012 * ww)) * np.clip((xx / ww - 0.5) / 0.35, 0, 1)
t = np.maximum(t, rim * 0.6)
# 5. contrast and soft tone bands (a light posterise blended back in)
t = np.clip(t, 0, 1) ** a.gamma
t = 1 / (1 + np.exp(-(t - 0.5) * 6.5))
t = (t - t.min()) / (t.max() - t.min() + 1e-6)
bands = np.round(t * 6) / 6
t = 0.7 * t + 0.3 * bands
g = np.clip(t * 255, 0, 255).astype(np.uint8)
# 6. the cut-out fades out at the bottom (no hard crop line across the shoulders)
fade = np.clip((hh - yy) / (0.22 * hh), 0, 1)
alpha = cv2.GaussianBlur(f * 255, (0, 0), 1.5) * fade
alpha = np.clip(alpha, 0, 255).astype(np.uint8)
g = (g.astype(np.float32) * (alpha > 8)).astype(np.uint8)

OUT_W = 480
g = cv2.resize(g, (OUT_W, OUT_W * 5 // 4), interpolation=cv2.INTER_AREA)
alpha = cv2.resize(alpha, (OUT_W, OUT_W * 5 // 4), interpolation=cv2.INTER_AREA)
os.makedirs(os.path.dirname(a.out), exist_ok=True)
cv2.imencode(".png", cv2.merge([g, g, g, alpha]))[1].tofile(a.out)
print("wrote", os.path.abspath(a.out), g.shape[::-1])
if os.environ.get("PREVIEW"):
    pv = (g.astype(np.float32) * alpha / 255).astype(np.uint8)
    cv2.imencode(".jpg", pv)[1].tofile(os.environ["PREVIEW"])
