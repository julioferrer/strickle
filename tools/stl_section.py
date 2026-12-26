"""Reads an exported STL and nothing else, finds the cut wall in it, and writes a cross-section grid for crosscheck3d.py.
usage: stl_section.py bell.stl claims.json out.json [elements_through_wall]. claims.json is only copied along, for the comparison printed at the end."""
import json, sys, numpy as np
raw = open(sys.argv[1], "rb").read(); n = int.from_bytes(raw[80:84], "little"); assert len(raw) == 84 + 50 * n
tri = np.frombuffer(raw, np.dtype([("n", "<f4", 3), ("v", "<f4", (3, 3)), ("a", "<u2")]), n, 84)["v"].astype(float)
V, F = np.unique(tri.reshape(-1, 3), axis=0, return_inverse=True); F = F.reshape(-1, 3)
E = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); fwd = set(map(tuple, E)); assert len(fwd) == len(E) and all((b, a) in fwd for a, b in fwd), "not watertight"
flat = (abs(V[:, 1]) < 1e-4) & (V[:, 0] > -1e-4); link = {}                # the half-plane y = 0, x >= 0
for a, b in fwd:
    if flat[a] and flat[b]: link.setdefault(a, set()).add(b)
ends = sorted((v for v in link if V[v, 0] < 1e-4), key=lambda v: V[v, 2]); assert len(ends) == 2, "expected two points on the axis"
walk = [ends[0]]; prev = None
while walk[-1] != ends[1]:
    nxt = [v for v in link[walk[-1]] if v != prev and v not in ends[:1]]; assert len(nxt) == 1, "the outline branches"; prev = walk[-1]; walk.append(nxt[0])
P = V[walk][:, [0, 2]] / 1000; assert len(P) % 2 == 0; h = len(P) // 2; inner, outer = P[:h][::-1], P[h:]   # both from lip to crown
steps = h - 1; assert steps % 2 == 0; nt = int(sys.argv[4]) if len(sys.argv) > 4 else 2; s = np.linspace(0, 1, 2 * nt + 1)[None, :, None]
G = outer[:, None] * (1 - s) + inner[:, None] * s; C = json.load(open(sys.argv[2]))
json.dump({**C, "ns": steps // 2, "nt": nt, "R": G[..., 0].ravel().tolist(), "Z": G[..., 1].ravel().tolist()}, open(sys.argv[3], "w"))
print(f"{sys.argv[1]}: {n} triangles, watertight, outline of {len(P)} points, mouth {2000 * P[:, 0].max():.1f} mm")
