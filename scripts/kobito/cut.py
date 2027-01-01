"""こびとげーむの絵を、紙に描いた絵の写真から切り抜く（pip install opencv-python-headless scipy pillow numpy）

使い方: python3 scripts/kobito/cut.py <1枚目の写真> <2枚目の写真> <出力フォルダ>
線で囲まれた内側は紙の白まで残し、外側は鉛筆の線だけを残して透明にする。
囲みは、左へ 90 度回して幅 1800 に縮めた写真の上の座標。
"""
import sys
import cv2
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

# 名前: (写真, 囲み, すき間をふさぐ太さ, 出力の長い辺)
CUTS = {
    'kiiro': (0, [(325, 440), (380, 425), (435, 360), (470, 288), (520, 290), (545, 345), (610, 342), (665, 385), (715, 375), (760, 420), (752, 480), (690, 510), (660, 510), (610, 560), (662, 600), (655, 668), (600, 650), (575, 568), (475, 568), (470, 672), (410, 668), (410, 630), (440, 605), (440, 552), (395, 525), (325, 525)], 15, 420),
    'aka': (1, [(120, 180), (420, 180), (420, 490), (120, 490)], 9, 420),
    'pink': (1, [(540, 232), (790, 232), (790, 555), (540, 555)], 9, 420),
    'murasaki': (1, [(945, 150), (1205, 150), (1205, 560), (945, 560)], 9, 420),
    'kinoko': (1, [(1285, 180), (1612, 180), (1612, 585), (1285, 585)], 9, 420),
    'ichigo': (1, [(330, 565), (595, 565), (595, 902), (330, 902)], 9, 420),
    'blueberry': (0, [(905, 375), (1065, 375), (1065, 490), (1040, 517), (985, 526), (968, 540), (945, 530), (905, 500)], 9, 240),
    'carrot': (0, [(1465, 215), (1568, 215), (1568, 362), (1535, 362), (1500, 318), (1490, 262), (1465, 262)], 9, 240),
    'heart': (0, [(1235, 372), (1345, 372), (1345, 480), (1235, 480)], 11, 200),
    'hime': (0, [(1218, 140), (1335, 140), (1342, 352), (1218, 352)], 9, 420),
    'cloud1': (0, [(795, 208), (970, 208), (970, 358), (795, 358)], 41, 300),
    'cloud2': (0, [(1010, 222), (1170, 222), (1170, 362), (1010, 362)], 15, 300),
}


def flatten(img):
    """紙の色むら（照明）を 2 次の面で見積もって、紙が白になるように割る"""
    h, w = img.shape[:2]
    y, x = np.mgrid[0:h, 0:w]
    x, y = x / w - .5, y / h - .5
    basis = np.stack([np.ones_like(x), x, y, x * x, y * y, x * y], -1)
    spread = img.max(2) - img.min(2)
    lum = img.mean(2)
    ring = np.zeros((h, w), bool)
    b = max(6, min(h, w) // 12)
    ring[:b], ring[-b:], ring[:, :b], ring[:, -b:] = True, True, True, True
    paper = ring & (lum > np.median(lum[ring]) * .93) & (spread < np.median(spread[ring]) + .06)
    for _ in range(3):
        fit = np.stack([basis @ np.linalg.lstsq(basis[paper], img[..., c][paper], rcond=None)[0] for c in range(3)], -1)
        paper = (np.abs(img / fit - 1).max(2) < .07)
    return np.clip(img / fit, 0, 1.05)


def cut(photo, polygon, close, size, threshold):
    k = photo.shape[1] / 1800
    pts = np.array(polygon) * k
    pad = 14
    x0, y0 = np.maximum(pts.min(0).astype(int) - pad, 0)
    x1, y1 = pts.max(0).astype(int) + pad
    img = flatten(photo[y0:y1, x0:x1])
    inside_poly = np.zeros(img.shape[:2], np.uint8)
    cv2.fillPoly(inside_poly, [(pts - [x0, y0]).astype(np.int32)], 1)
    poly = inside_poly.astype(bool)

    smooth = cv2.GaussianBlur(img.astype(np.float32), (0, 0), 1.0)
    strength = np.maximum(1 - smooth.min(2), 0)          # 紙からどれだけ色が付いているか
    ink = (strength > threshold) & poly
    # 小さなごみ（紙の目・影）を捨てる
    lab, n = ndi.label(ndi.binary_dilation(ink, iterations=2))
    sizes = ndi.sum(ink, lab, range(1, n + 1))
    ink &= np.isin(lab, 1 + np.flatnonzero(sizes > max(60, sizes.max() * .02)))

    ell = cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (close, close))
    padded = np.pad(ink.astype(np.uint8), 30)
    wall = cv2.morphologyEx(padded, cv2.MORPH_CLOSE, ell)
    solid = ndi.binary_fill_holes(wall)[30:-30, 30:-30]
    solid = cv2.morphologyEx(solid.astype(np.uint8), cv2.MORPH_OPEN, ell).astype(bool)  # 線だけの所は外側として扱う
    body = cv2.GaussianBlur(solid.astype(np.float32), (0, 0), 1.0)
    line = np.clip((strength - threshold * .6) / (threshold * 1.3), 0, 1) * cv2.GaussianBlur(ndi.binary_dilation(ink, iterations=2).astype(np.float32), (0, 0), 1)
    alpha = np.maximum(body, line)

    # 少し鮮やかに。紙の白は、ほぼ白にそろえる
    lum = img.mean(2, keepdims=True)
    color = np.clip(lum + (img - lum) * 1.35, 0, 1)
    color = np.clip(color * 1.06, 0, 1) ** 1.1
    # 外側に残した線は、紙の白を抜いて、色の付いた背景の上でも濃く見えるようにする
    a = np.maximum(alpha, .05)[..., None]
    outside = np.clip((color - (1 - a)) / a, 0, 1) * .6
    color = color * body[..., None] + outside * (1 - body[..., None])
    out = np.dstack([color, np.clip(alpha, 0, 1)])
    ys, xs = np.where(alpha > .1)
    out = out[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
    im = Image.fromarray((out * 255).astype(np.uint8), 'RGBA')
    im.thumbnail((size, size), Image.LANCZOS)
    return im


def main(first, second, out):
    photos = [np.asarray(Image.open(f).convert('RGB').rotate(90, expand=True)).astype(np.float64) / 255 for f in (first, second)]
    for name, (which, polygon, close, size) in CUTS.items():
        im = cut(photos[which], polygon, close, size, .17 if which else .085)
        im.save(f'{out}/{name}.webp', quality=88, method=6)
        print(name, im.size)


main(*sys.argv[1:4])
