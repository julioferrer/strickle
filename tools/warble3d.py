"""Independent check of src/core/casting.js: a bell cast out of round, as a full 3D solid (scikit-fem, 27-node hexahedra, no Fourier expansion).
The outer skin is moved by d*cos(2n theta). Both members of each pair are solved on a sector of 180/n degrees: the cos one with mirror planes, the sin one with
planes that forbid in-plane motion instead. usage: warble3d.py grid.json n d_metres elements_round"""
import json, sys, numpy as np, skfem as fem
from skfem.helpers import dot, ddot, sym_grad, trace
from scipy.sparse import coo_matrix
from scipy.sparse.linalg import eigsh
G = json.load(open(sys.argv[1])); n = int(sys.argv[2]); d = float(sys.argv[3]); na = int(sys.argv[4]); al = np.pi / n
ns, nt = G["ns"], G["nt"]; m = 2 * nt + 1; R = np.array(G["R"]).reshape(-1, m); Z = np.array(G["Z"]).reshape(-1, m); E, nu, rho = (G["mat"][k] for k in ("E", "nu", "rho"))
def solve(d, anti):
    mesh2 = fem.MeshHex2.from_mesh(fem.MeshHex.init_tensor(np.arange(ns + 1.), np.arange(nt + 1.), np.arange(na + 1.)))
    s, t, a = mesh2.doflocs; i = np.rint(2 * s).astype(int); j = np.rint(2 * t).astype(int); th = a / na * al
    wr, wz = R[:, 0] - R[:, -1], Z[:, 0] - Z[:, -1]; h = np.hypot(wr, wz); shift = d * np.cos(2 * n * th) * (1 - j / (m - 1))
    r, z = R[i, j] + shift * (wr / h)[i], Z[i, j] + shift * (wz / h)[i]; keep = R[i, j] < 1e-9; r[keep] = 0
    mesh = fem.MeshHex2(np.array([r * np.cos(th), r * np.sin(th), z]), mesh2.t); B = fem.Basis(mesh, fem.ElementVector(fem.ElementHex2()), intorder=5)
    lam, mu = E * nu / (1 + nu) / (1 - 2 * nu), E / 2 / (1 + nu)
    K = fem.BilinearForm(lambda u, v, w: 2 * mu * ddot(sym_grad(u), sym_grad(v)) + lam * trace(sym_grad(u)) * trace(sym_grad(v))).assemble(B); M = fem.BilinearForm(lambda u, v, w: rho * dot(u, v)).assemble(B)
    pts = B.doflocs[:, ::3]; q = pts.shape[1]; _, node = np.unique(np.round(pts / 1e-9).astype(np.int64), axis=1, return_inverse=True); node = node.ravel(); nn = node.max() + 1
    first = np.zeros(nn, int); first[node] = np.arange(q); P = pts[:, first]; rad = np.hypot(P[0], P[1]); ang = np.arctan2(P[1], P[0]); own = []; col = 0
    for k in range(nn):
        if rad[k] < 1e-9: dirs = [] if anti or n > 1 and False else [(0, 0, 1)]
        elif abs(ang[k]) < 1e-7: dirs = [(0, 1, 0)] if anti else [(1, 0, 0), (0, 0, 1)]
        elif abs(ang[k] - al) < 1e-7: dirs = [(-np.sin(al), np.cos(al), 0)] if anti else [(np.cos(al), np.sin(al), 0), (0, 0, 1)]
        else: dirs = [(1, 0, 0), (0, 1, 0), (0, 0, 1)]
        own.append([(col + i, v) for i, v in enumerate(dirs)]); col += len(dirs)
    T = [(3 * p + x, c, v[x]) for p in range(q) for c, v in own[node[p]] for x in range(3) if v[x]]; I, J, V = zip(*T); C = coo_matrix((V, (I, J)), shape=(3 * q, col)).tocsr()
    w = eigsh((C.T @ K @ C).tocsc(), 9, (C.T @ M @ C).tocsc(), sigma=(2 * np.pi * 60) ** 2, which="LM", return_eigenvectors=False); f = np.sort(np.sqrt(np.clip(w, 0, None)) / 2 / np.pi); return f[f > 5]
c0, s0, c, s = solve(0, False), solve(0, True), solve(d, False), solve(d, True); pick = lambda f, x: f[np.argmin(abs(f - x))]
for o in G["modes"]:                                                    # the unsplit pair differ by a little mesh error, which is taken off
    a, b = pick(c0, o["f"]), pick(s0, o["f"]); part = np.log(pick(c, a) / a) - np.log(pick(s, b) / b); print(json.dumps({"n": n, "f": o["f"], "f3": a, "ours": o["apart"] * d, "solid": part}))
