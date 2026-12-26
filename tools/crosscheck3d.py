"""Independent check: the same bell as a full 3D solid (27-node hexahedra) in scikit-fem, Cartesian elasticity,
no Fourier expansion and no code shared with src/core/fem.js. usage: crosscheck3d.py grid.json sector_degrees elements_round"""
import json, sys, numpy as np, skfem as fem
from skfem.helpers import dot, ddot, sym_grad, trace, eye
from scipy.sparse.linalg import eigsh
from scipy.sparse import bmat, csr_matrix
G = json.load(open(sys.argv[1])); deg = float(sys.argv[2]); na = int(sys.argv[3])
ns, m = G["ns"], 3; R = np.array(G["R"]).reshape(-1, m); Z = np.array(G["Z"]).reshape(-1, m); E, nu, rho = (G["mat"][k] for k in ("E", "nu", "rho"))
al = np.radians(deg)
base = fem.MeshHex.init_tensor(np.arange(ns + 1.), np.array([0., 1.]), np.arange(na + 1.))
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
# symmetry planes: normal displacement zero at theta = 0 and theta = al (penalty)
X = B.doflocs; n = X.shape[1]; pts = X[:, ::3]; ang = np.arctan2(pts[1], pts[0]); P = 1e6 * abs(K).max(); rows, cols, vals = [], [], []
for plane, nv in ((0., (0., 1.)), (al, (-np.sin(al), np.cos(al)))):
    for q in np.nonzero(abs(ang - plane) < 1e-7)[0]:
        for c in range(2):
            for d in range(2): rows.append(3 * q + c); cols.append(3 * q + d); vals.append(P * nv[c] * nv[d])
K = K + csr_matrix((vals, (rows, cols)), shape=K.shape)
sig = (2 * np.pi * 100) ** 2; w = eigsh(K, 16, M, sigma=sig, which="LM", return_eigenvectors=False)
f3 = np.sort(np.sqrt(np.clip(w, 0, None)) / 2 / np.pi); f3 = f3[f3 > 20]
print(f"sector {deg:.0f} deg, {n} dofs")
for h in (2, 4) if deg == 90 else (3, 6):
    for f in G["f"][str(h)][:3]:
        if f < f3.max() * .97: g = f3[np.argmin(abs(f3 - f))]; print(f"  n={h}  ours {f:9.2f}   3D solid {g:9.2f}   {1200 * np.log2(f / g):+.2f} cents")
