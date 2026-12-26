# Validation protocol (written and committed before any of these bells was solved)
1. **McLachlan-Hasell patent bells.** Free boundary. E, rho cancel in ratios; nu = 0.34. Lowest mode for each of m = 2..8.
   Pass: every ratio f(m)/f(2) within 1% of the patent's. This is FEM against FEM.
2. **Perrin's Taylor bell (measured).** Profile traced from the paper's Fig. 1, isotropic scale from the diameter alone.
   E = 103 GPa, nu = 0.38, rho = 8850 (the authors' values, not adjusted). Free boundary. Partials are matched in frequency
   order within each number of meridians, skipping the paper's "rogue" mode. Doublets are compared at their mean.
   Pass: first 10 partials each within 2%. Everything up to 4300 Hz is reported, misses included.
3. Known geometry error before solving: traced mass 217.6 kg against 214 published (+1.7%); height 55.2 cm against 56.6 (-2.4%).
   A variant stretched vertically to 56.6 cm is reported as a sensitivity check, not as the result.

# Sound (written 26 Dec 2026, before the strike or radiation code existed)
4. **Decay rates.** Our base profile (a Taylor-like bell, not the Perpignan profile) scaled so its prime matches D5 and D6. Radiation from a boundary-element
   model with no free parameter; metal loss is one loss factor, the same for every partial of both bells, fitted to these 12 numbers.
   Pass: every one of the 12 within a factor of 2.
5. **Contact time.** Clapper meets the bell through Hertz contact, the bell answers with its own modes. No fitted parameter. Base profile scaled to each mouth
   diameter. Pass: total contact time within 30% of the measured value (nearest edge of the range) for all three bells.
