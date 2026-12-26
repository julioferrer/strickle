# Is the solver right? (26 Dec 2026, revised after review)
Reproduce: `npm test`, `npm run validate`, `npm run infer`, `npm run recheck`, and the 3D check at the bottom.

**Short answer.** For a given shape and material, yes: to within a few cents. Exact solutions and an independent 3D solid model agree.
**The pre-set comparison with a measured bell was not passed**: from the published drawing, the first ten partials come out 4.9% off (rms), one by 8%.

| Check | Result |
|---|---|
| Exact thin ring, solid cylinder (torsion), solid sphere | within 0.1% (`npm test`) |
| Free circular plate against tabulated values, closed at the axis | within 0.6% (finite thickness, tabulated for thin plates) |
| Independent 3D solid FEM on five optimised bells | 2m = 4, 6, 8: worst **3.4 cents**, typically under 1. 2m = 12: worst 4.4 (3D mesh is coarse there) |
| Reported mesh (40x2) against 80x3 | worst 1.2 cents over ten designs |
| Live mesh (20x1) against reported mesh | typically 6 cents on the worst partial, up to 45 on extreme shapes. **Never quote the live mesh.** |
| McLachlan-Hasell patent bells (their FEM) | 7 of 12 ratios within 1%, 11 of 12 within 1.2%, worst -2.4% |
| Taylor bell measured by Perrin et al. 1983, traced from their figure | first 10: rms 4.9% (limit was 2% each; **fail**). All 49: rms 3.9% |

*Correction.* An earlier version claimed agreement with 3D "within half a cent". That run used our own cross-section grid, so it could not see that
grid's error, and it left out the crown. The check above uses a finer, unevenly spaced grid of its own and includes the crown.

## Why the patent ratios differ
Printed coordinates are rounded to 0.1 mm on walls about 3 mm thick at the rim: up to 0.8% by itself. The patent gives no material. Moving Poisson's
ratio by 0.04 either side of our 0.34 shifts ratios by up to 1.3%. The (8,0) outlier of Example 1 (-2.4%) is not fully covered by these. A coarse 3D
mesh overestimates high-meridian modes, as our own 3D runs show, which would push the same way; the patent does not describe its mesh, so that is a guess.

## Why the measured bell differs
Since the 3D and axisymmetric models agree on a given shape, the error is most likely in the inputs: the drawing, the material constants, or both.
We cannot tell which. Each of these reduces it without explaining it fully (`npm run validate`, `npm run infer`):

| Change | First 10 | 11-49 | Fitted to |
|---|---|---|---|
| None | 4.9% | 3.6% | nothing |
| Height and wall thickness from published height and mass | 3.4% | (all 49: 2.0%) | no frequency |
| Stiffness 5% lower (98 GPa) | 4.0% | 2.2% | partials 1-10, one number |
| Profile bent by up to 3.5 mm | 0.5% | 1.9% | partials 1-10, 17 numbers with priors |

`infer` works on a coarser grid, so its own "before" figures are slightly higher (5.0% and 4.0%).

## 3D check
```
uv venv out/venv --python 3.12 && VIRTUAL_ENV=out/venv uv pip install scikit-fem
node tools/crosscheck_dump.mjs out/major.json "C E G"
out/venv/bin/python tools/crosscheck3d.py out/major.json 90 14 16    # 2m = 0, 4, 8, 12
out/venv/bin/python tools/crosscheck3d.py out/major.json 60 10 12    # 2m = 0, 6, 12
```
