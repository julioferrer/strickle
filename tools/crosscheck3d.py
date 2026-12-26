"""Independent check: the same bell as a full 3D solid (27-node hexahedra) in scikit-fem, Cartesian elasticity,
no Fourier expansion, no code shared with src/core/fem.js, and its own cross-section grid. The crown is closed at the axis. usage: crosscheck3d.py grid.json sector_degrees elements_round"""
import json, sys, numpy as np, skfem as fem
from skfem.helpers import dot, ddot, sym_grad, trace, eye
from scipy.sparse.linalg import eigsh
G = json.load(open(sys.argv[1])); deg = float(sys.argv[2]); na = int(sys.argv[3])
ns, nt = G["ns"], G["nt"]; m = 2 * nt + 1; R = np.array(G["R"]).reshape(-1, m); Z = np.array(G["Z"]).reshape(-1, m); E, nu, rho = (G["mat"][k] for k in ("E", "nu", "rho"))
al = np.radians(deg)
base = fem.MeshHex.init_tensor(np.arange(ns + 1.), np.arange(nt + 1.), np.arange(na + 1.))
mesh2 = fem.MeshHex2.from_mesh(base)                                    # 27-node geometry, so curved walls are kept
s, t, a = mesh2.doflocs; i = np.rint(2 * s).astype(int); j = np.rint(2 * t).astype(int); th = a / na * al
assert np.allclose(2 * s, i) and np.allclose(2 * t, j)
r, z = R[i, j], Z[i, j]
mesh = fem.MeshHex2(np.array([r * np.cos(th), r * np.sin(th), z]), mesh2.t)
e = fem.ElementVector(fem.ElementHex2()); B = fem.Basis(mesh, e, intorder=5)
lam, mu = E * nu / (1 + nu) / (1 - 2 * nu), E / 2 / (1 + nu)
@fem.BilinearForm
def stiff(u, v, w): return 2 * mu * ddot(sym_grad(u), sym_grad(v)) + lam * trace(sym_grad(u)) * trace(sym_grad(v))
@fem.BilinearForm
def mass(u, v, w): return rho * dot(u, v)
K, M = stiff.assemble(B), mass.assemble(B)
# symmetry planes: no displacement across theta = 0 and theta = al. On the axis, copies of the same point are tied together.
from scipy.sparse import coo_matrix
X = B.doflocs; pts = X[:, ::3]; q = pts.shape[1]; assert np.allclose(X[:, 1::3], pts) and np.allclose(X[:, 2::3], pts)
key = np.round(pts / 1e-9).astype(np.int64); _, node = np.unique(key, axis=1, return_inverse=True); node = node.ravel(); nn = node.max() + 1
first = np.zeros(nn, int); first[node] = np.arange(q); P0 = pts[:, first]; rad = np.hypot(P0[0], P0[1]); ang = np.arctan2(P0[1], P0[0]); axis = rad < 1e-9
rows, cols, vals = [], [], []; col = 0; own = {}
for k in range(nn):                                                     # free directions of each distinct node
    if axis[k]: dirs = [(0, 0, 1)] + ([(1, 0, 0)] if abs(deg - 180) < 1e-9 else [])   # what both planes allow
    elif abs(ang[k]) < 1e-7: dirs = [(1, 0, 0), (0, 0, 1)]
    elif abs(ang[k] - al) < 1e-7: dirs = [(np.cos(al), np.sin(al), 0), (0, 0, 1)]
    else: dirs = [(1, 0, 0), (0, 1, 0), (0, 0, 1)]
    own[k] = [(col + i, d) for i, d in enumerate(dirs)]; col += len(dirs)
for p in range(q):
    for c, d in own[node[p]]:
        for x in range(3):
            if d[x]: rows.append(3 * p + x); cols.append(c); vals.append(d[x])
C = coo_matrix((vals, (rows, cols)), shape=(3 * q, col)).tocsr(); K, M = (C.T @ K @ C).tocsc(), (C.T @ M @ C).tocsc(); n = col
sig = (2 * np.pi * 60) ** 2; w = eigsh(K, int(sys.argv[4]) if len(sys.argv) > 4 else 16, M, sigma=sig, which="LM", return_eigenvectors=False)
f3 = np.sort(np.sqrt(np.clip(w, 0, None)) / 2 / np.pi); f3 = f3[f3 > 5]
print(f"{G['spec']}: sector {deg:.0f} deg, section grid {ns}x{nt}, {na} round, {n} dofs")
for h in {90: (0, 2, 4, 6), 60: (0, 3, 6), 180: (0, 1, 2, 3, 4, 5)}[int(deg)]:
    for o in G["f"][str(h)]:
        f = o["f"]
        if o["twist"] or f > f3.max() * .98: continue                   # twisting modes are excluded by these symmetry planes
        g = f3[np.argmin(abs(f3 - f))]; print(f"  n={h}  ours {f:9.2f}   3D solid {g:9.2f}   {1200 * np.log2(f / g):+.2f} cents")
