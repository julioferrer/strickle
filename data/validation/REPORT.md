# Is the solver right? (26 Dec 2026)
Reproduce: `npm test`, `npm run validate`, `npm run infer`, and the 3D check at the bottom.

**Short answer.** The solver is right. It agrees with exact solutions and with an independent 3D solid model to within half a cent.
**The pre-set comparison with a measured bell was not passed**: from the published drawing alone, partials come out 3.9% off (rms), some by 8%.

| Check | Result |
|---|---|
| Exact ring, cylinder and sphere modes | within 0.1% (`npm test`) |
| Independent 3D solid FEM (scikit-fem, no shared code), same shape | 11 modes, worst difference **0.42 cents**, shrinking as the 3D mesh is refined |
| Mesh refinement, five principal partials | 0.9 cents |
| McLachlan-Hasell patent bells (their FEM) | 7 of 12 ratios within 1%, 11 of 12 within 1.2%, worst -2.4% |
| Taylor bell measured by Perrin et al. 1983, traced from their figure | first 10: rms 4.9% (limit was 2% each; **fail**). All 49: rms 3.9% |

## Why the patent ratios differ
Printed coordinates are rounded to 0.1 mm on walls about 3 mm thick at the rim: up to 0.8% by itself. The patent gives no material, and Poisson's
ratio between 0.30 and 0.38 moves ratios by up to 1.3%. The (8,0) outlier of Example 1 (-2.4%) is not fully covered by these. A coarse 3D mesh
overestimates high-meridian modes, as our own 3D runs show, which would push the same way; the patent does not describe its mesh, so that is a guess.

## Why the measured bell differs
Since 3D and axisymmetric models agree on the traced shape, the error is in the inputs: the shape or the material constants, not the solver.
- One scan pixel is 0.4 mm and the waist is about 17 mm thick. The trace also misses the published height (55.2 against 56.6 cm) and mass (217.6 against 214 kg).
- Setting scale and wall thickness from published height and mass, using no frequency, cuts the error over all 49 partials from 3.9% to 2.2% (first ten still 3.6%).
- Letting the profile bend to fit partials 1-10 cuts the error on the **39 partials the fit never saw** from 4.0% to 1.9%. It needs wall shifts of up to
  3.5 mm, more than tracing error alone, so the published figure is probably schematic to a few millimetres.

## 3D check
```
uv venv out/venv --python 3.12 && VIRTUAL_ENV=out/venv uv pip install scikit-fem
mkdir -p out && node tools/crosscheck_dump.mjs out/grid.json
out/venv/bin/python tools/crosscheck3d.py out/grid.json 90 20    # n = 2, 4
out/venv/bin/python tools/crosscheck3d.py out/grid.json 60 16    # n = 3, 6
```
