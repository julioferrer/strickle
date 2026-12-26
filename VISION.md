# Strickle: a foundry for bells that never existed

*(A strickle is the board, cut to a bell's profile, that founders sweep around to shape the mould.)*

## What it is
A bell's sound is decided by its shape. Strickle runs that both ways, live, in a browser:

- **Shape to sound.** Drag the profile of a bell and hear it change, because its vibrations are
  being re-solved from elasticity as you drag. Nothing is sampled.
- **Sound to shape.** Name a chord and it finds a castable bronze profile whose partials ring it.
- **The Atlas.** A map of *possible* bells: which chords a bell can ring, which it can't, and why.
  Slide a finger across it and the bell morphs and sings. This map is the heart of the project.
- **The foundry.** Strike it anywhere with any clapper, hear casting flaws warble, tune it on a lathe,
  play a carillon of bells, export geometry.

## Who would love it
Carillonneurs and bell-ringers, composers and sound designers, makers, physics teachers, and anyone
who has stood under a church tower and wondered why it sounds like that. It must delight someone on
a phone who knows none of this.

## What is NOT new (say so in the product)
Schoofs, Lehr and colleagues at Eindhoven optimised a major-third bell with FEM in the 1980s.
McLachlan & Hasell designed harmonic bells in Australia. Lee (2020) tuned virtual FEM bells. Faust
"Foundry" goes from cross-section to a playable model. Our contribution is live interaction, arbitrary
targets, the Atlas, and published validation. We found no equivalent in a brief search; that isn't proof.

## Criteria for "extraordinary" (each one a test, not a claim)
| # | Criterion | Pass mark |
|---|---|---|
| C1 | Solver is right | Within 0.1% of analytic ring, sphere and cylinder modes; mesh-converged to 2 cents on bell partials |
| C2 | It matches bells other people measured or computed | Data transcribed and committed BEFORE solving. McLachlan-Hasell patent bells: frequency ratios within 1%. Perrin 1983 Taylor bell: first 10 modes within 2%. Misses published too |
| C3 | It can ring what you ask | 100 pre-registered random five-partial targets under castability limits: at least 80% within 5 cents. For the rest it says so and names the conflicting partials |
| C4 | It is live | Profile drag to new sound: median 33 ms or less on this Mac, 120 ms or less at 4x CPU throttle |
| C5 | The audio is the physics | Spectral peaks of rendered audio within 2 cents of the eigenvalues; decay times within a factor of 2 of published bell measurements; every empirical constant labelled in the UI |
| C6 | The Atlas is real | At least 1,000 solved bells; at 50 random points, interpolated bells re-solve to within 10 cents of what the map says; unreachable regions shown and explained |
| C7 | An independent method agrees | A separately written 3D solid FEM, fed only the exported mesh, agrees on the five partials within 10 cents for 5 optimised bells. Export is watertight |
| C8 | A stranger gets it | Fresh reviewer at phone size, no instructions: rings a bell within 10 s, makes a chord bell within 60 s, and can explain afterwards why bells sound as they do |
| C9 | People stay | Fresh reviewer still finds new things after 10 minutes and names one they would show a friend |
| C10 | It lasts | One HTML file under 3 MB, no network requests, works offline in Chrome, Safari and Firefox |

## Honesty rules
- Never say a bell "would work" when cast. Say "predicted"; casting shifts partials and splits doublets.
- Frequencies are physics. Damping is the weakest part and partly empirical. Label it.
- Strike note is a perception, not a mode. Show it as a model's estimate.
