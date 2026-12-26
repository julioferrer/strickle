"""Trace the bell section in Perrin et al. (1983) Fig. 1 from a 600 dpi crop.
usage: digitise_perrin.py crop.png out.json
Scale comes only from the published diameter. Mass, height and slant length are reported as checks.
No frequency is used here."""
import json, sys
import numpy as np
from scipy import ndimage as nd
from skimage import io, measure
im = io.imread(sys.argv[1]);  im = im[..., :3].mean(2) if im.ndim == 3 else im
ink = im < 128; ink[1500:] = False
lab, n = nd.label(ink, np.ones((3, 3)))
ink = lab == 1 + np.argmax(nd.sum(ink, lab, range(1, n + 1)))          # biggest connected drawing
ink = nd.binary_closing(ink, iterations=2)
solid = nd.binary_fill_holes(ink)
# half stroke width: distance transform maximum along strokes
dt = nd.distance_transform_edt(ink); half = float(np.median(dt[(dt == nd.maximum_filter(dt, 5)) & ink]))
sd = nd.distance_transform_edt(solid) - nd.distance_transform_edt(~solid)
sd = nd.gaussian_filter(sd, 1.5)
c = max(measure.find_contours(sd, half), key=len)[:, ::-1]             # x, y in pixels, stroke centreline
# matching outer/inner stations read off the drawn element edges (pixels in the crop)
A = [((93,1470),(165,1452)),((150,1322),(250,1412)),((220,1275),(310,1347)),((265,1237),(347,1282)),((303,1190),(373,1235)),
     ((340,1142),(407,1170)),((367,1090),(432,1112)),((403,1018),(457,1040)),((437,930),(487,933)),((470,843),(508,853)),
     ((484,765),(525,768)),((496,690),(531,697)),((505,608),(548,612)),((512,518),(560,521)),((512,427),(567,430)),
     ((517,385),(571,393)),((520,290),(595,310)),((577,222),(628,277)),((637,187),(670,257)),((692,158),(728,238)),
     ((745,135),(772,207)),((797,82),(822,203)),((886,82),(888,203)),((981,82),(981,203))]
near = lambda p: int(np.argmin(((c - np.array(p)) ** 2).sum(1)))
N = len(c)
def arc(i, j, m, sgn):                                                  # m+1 equal-arclength samples from i to j
    idx = [i]
    while idx[-1] != j: idx.append((idx[-1] + sgn) % N)
    p = c[idx]; s = np.r_[0, np.cumsum(np.hypot(*np.diff(p, axis=0).T))]
    return np.c_[np.interp(np.linspace(0, s[-1], m + 1), s, p[:, 0]), np.interp(np.linspace(0, s[-1], m + 1), s, p[:, 1])]
def path(side):
    ids = [near(a[side]) for a in A]
    d = [(ids[k + 1] - ids[k]) % N for k in range(len(ids) - 1)]
    sgn = 1 if np.median(d) < N / 2 else -1
    out = [arc(ids[0], ids[0], 0, sgn)]
    for k in range(len(ids) - 1): out.append(arc(ids[k], ids[k + 1], 4, sgn)[1:])
    return np.vstack(out)
outer, inner = path(0), path(1)
axis = (outer[-1, 0] + inner[-1, 0]) / 2
cm = 35.1 / (axis - outer[:, 0].min()); base = c[:, 1].max()
f = lambda p: np.c_[np.maximum(0, (axis - p[:, 0]) * cm), (base - p[:, 1]) * cm]
O, I = f(outer), f(inner)
O[-1, 0] = I[-1, 0] = 0
poly = np.vstack([O, I[::-1]]); r, z = poly.T; r2, z2 = np.roll(r, -1), np.roll(z, -1)
vol = abs(np.pi / 3 * ((z2 - z) * (r * r + r * r2 + r2 * r2)).sum())
sh = 4 * 16                                                             # station at the shoulder corner
slant = np.hypot(*np.diff(O[:sh + 1], axis=0).T).sum()
rep = dict(half_stroke_px=round(half, 2), cm_per_px=round(cm, 6), height_cm=round(float(O[:, 1].max()), 2), volume_cm3=round(vol, 1),
           mass_kg_at_8850=round(vol * 8.85e-3, 1), slant_to_shoulder_cm=round(float(slant), 1))
print(rep)
json.dump(dict(source="Perrin, Charnley & de Pont, J. Sound Vib. 90 (1983) 29-49, Fig. 1, traced by tools/digitise_perrin.py",
    published=dict(diameter_cm=70.2, height_cm=56.6, mass_kg=214, slant_to_shoulder_cm=54, E_GPa=103, nu=.38, rho=8850, support="free (four springs)"),
    check=rep, stationsPerSegment=4, outer=np.round(O, 3).tolist(), inner=np.round(I, 3).tolist()), open(sys.argv[2], "w"))
if len(sys.argv) > 3:
    from PIL import Image, ImageDraw
    v = Image.open(sys.argv[1]).convert("RGB"); d = ImageDraw.Draw(v)
    d.line([tuple(p) for p in outer], fill=(255, 0, 0), width=2); d.line([tuple(p) for p in inner], fill=(0, 90, 255), width=2)
    for a, b in zip(outer[::4], inner[::4]): d.line([tuple(a), tuple(b)], fill=(0, 170, 0), width=2)
    v.save(sys.argv[3])
