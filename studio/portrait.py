# Prepares the About portrait for the ASCII effect: crops the photo to 4:5 around the person, separates them from a
# plain background, evens out the light and writes public/about/portrait.png (grey levels + alpha cut-out).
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
ap.add_argument("--gamma", type=float, default=0.9)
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

# grey levels with local contrast (CLAHE) so the face reads in characters, then a gentle gamma
g = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
g = cv2.createCLAHE(clipLimit=2.2, tileGridSize=(6, 6)).apply(g)
g = np.clip(255 * (g / 255.0) ** a.gamma, 0, 255).astype(np.uint8)
alpha = cv2.GaussianBlur(m.astype(np.float32) * 255, (0, 0), 1.5).astype(np.uint8)

OUT_W = 480
g = cv2.resize(g, (OUT_W, OUT_W * 5 // 4), interpolation=cv2.INTER_AREA)
alpha = cv2.resize(alpha, (OUT_W, OUT_W * 5 // 4), interpolation=cv2.INTER_AREA)
os.makedirs(os.path.dirname(a.out), exist_ok=True)
cv2.imencode(".png", cv2.merge([g, g, g, alpha]))[1].tofile(a.out)
print("wrote", os.path.abspath(a.out), g.shape[::-1])
