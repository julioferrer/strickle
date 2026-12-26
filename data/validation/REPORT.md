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

## Sound: decay rates and contact time (protocol items 4 and 5)
Measured values and pass marks were committed before this code existed (502b069). Run `npm run decay` and `npm run contact`.

**Decay rates: 11 of 12 partials within a factor of 2, so by the rule fixed in advance (all 12) it FAILED, narrowly.** The miss is the D6 bell's nominal, 2.25 times
too fast. Ten of the twelve are within a factor of 1.42. The model reproduces the uneven pattern of the D5 bell, where the nominal dies fast, the
twelfth slowly and the upper octave fast. The one fitted number, metal loss, comes out at 2.2e-4, close to published values for bells (roughly 2e-4 to 4e-4).

**Contact time: FAILED, 0 of 3 within 30%.** Solid cast iron on bronze leaves the bell too soon: 1.05 ms against 3.5, 0.60 against 1.0 to 1.3, 0.46 against 0.8.
Strike point, speed and how the bell is held don't explain it (each moves the time by a factor of 1.6 at most), nor do later touches: there are none within 12 ms.
We don't know the cause. The instrument therefore uses a **fitted** contact softness, 0.03 of cast iron's stiffness, which gives 3.0, 1.38 and 0.77 ms. One number
fitting three bells is encouraging, but it is a fit and not a test. It decides how bright the strike sounds.

**Correction.** The first version of this section (commit 065113b onwards) said 8 of 12 and 2 of 3, and blamed walls too thin for small bells. That was wrong. The shapes of
the modes were scaled as if each had 1/pi of its real mass, so sound drained energy pi times too fast and the bell gave way too easily, which flattered the contact times.
A reviewer found it by integrating round the axis. Our energy test had missed it because it made the same assumption. A thin-ring test against an exact formula now guards it.
Frequencies were never affected.

## Second opinion from the exported file (criterion C7, 26 Dec 2026)
Five very different bells from the Atlas were exported as STL. `tools/stl_section.py` reads only the triangles: it checks that every edge is shared by two of them, finds the
cut wall and builds its own grid. `tools/crosscheck3d.py` then solves it as a 3D solid in scikit-fem, sharing no code with ours. All 25 tones agree within 4.3 cents (limit 10; it was 6.2 on five bells of the first Atlas, before the map was remade),
23 of them within 3. Nearly all differences have the sign of a 3D mesh that isn't quite converged: refining the first bell moved the gap from -12 to -1 cent.
The mesh was fixed after that first bell, before the other four were run, and not changed since. Raw output: `second-opinion.txt`.
This shows the arithmetic is right. It says nothing about whether real bronze behaves like the model; that is criterion C2.
