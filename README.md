# Strickle

**There is a chord inside every bell.** A scrolling story about why bells sound the way they do, for curious people with no physics background, and a workshop where you can make your own.

- [The story](https://julioferrer.github.io/strickle/)
- [The workshop](https://julioferrer.github.io/strickle/strickle.html)

![A bronze bell in a dim cathedral](https://julioferrer.github.io/strickle/card.png)

Every sound is worked out in your browser from the shape of the metal. Nothing is recorded. Bend the wall and the notes move. Pick a chord and the computer bends the wall until one blow rings it.

*(A strickle is the board, cut to a bell's profile, that founders sweep around to shape the mould.)*

## How it works

1. **Shape to notes.** The wall is cut into small pieces. From the stiffness and weight of bronze, a finite element solver finds the ways the wall can vibrate. Each way is one note. (`src/core/fem.js`)
2. **Notes to sound.** How hard the clapper excites each note, how well the bell sends it into the air, and how fast it fades. The sum is what you hear. (`strike.js`, `radiation.js`, `voice.js`)
3. **Chord to shape.** The same thing backwards: how each bit of wall shifts each note, then a small change, and again, until the notes are right and the shape still keeps to limits meant to keep it castable. (`gradient.js`, `design.js`)

## What came before

Working out a bell's sound from its shape is not new. Perrin, Charnley and dePont studied the vibrations of an English church bell this way in 1983. In the 1980s Schoofs and colleagues in Eindhoven used a computer to design a bell with a major third, and it was cast. McLachlan and Hasell later designed other unusual bells in Australia. What this project adds is doing it live in a browser, in both directions, for a chord you choose. The papers are linked at the end of the story.

## How far to trust it

- A separate 3D program agrees with the notes to within a twentieth of a semitone.
- Against the first ten notes of a real English church bell, the typical gap is about 5%, a little under a semitone. That missed the 2% limit set beforehand. The shape came from a published drawing, which may be part of the reason.
- Of 100 random five-note targets, chosen before trying any, 96 came within a twentieth of a semitone.
- Two values are matched to real bells, not worked out: how fast bronze soaks up sound, and how softly the clapper lands. The church echo in the story is made up.
- None of these bells has been cast. What they ring is a prediction.

The limits were written down before the results, and the misses are kept: see [the protocol](data/validation/PROTOCOL.md) and [the report](data/validation/REPORT.md). [VISION.md](VISION.md) is the original plan; some of it, like the lathe, was built and later taken out.

## Run it

Clone it and open `dist/index.html` or `dist/strickle.html`. Each is a single file that loads nothing else.

To work on it you need Node (written with version 25). There is nothing to install.

```sh
npm test            # the unit tests
npm run build       # src/ to dist/
npm run validate    # the solver against known answers and published bells
npm run design -- "C E G"    # find a bell for a chord
```

`npm run story`, `story-play`, `shop` and `site-check` use the pages like a person would, in a hidden Chrome. They expect Chrome in its usual place on a Mac. `tools/crosscheck3d.py` is the separate 3D check and needs [scikit-fem](https://github.com/kinnala/scikit-fem).

## Where things are

| Folder | What is in it |
|---|---|
| `src/core` | The physics: solver, shape finder, strike, sound, export |
| `src/story` | The scrolling story |
| `src/app` | The workshop, the carillon and the atlas |
| `data` | Measured and published bells, test targets, precomputed bells |
| `tools` | Build, checks and experiments |
| `test` | Unit tests |

The website itself is on the `gh-pages` branch.

## Licence

The code is under the [MIT licence](LICENSE). Three.js and the typefaces Hanken Grotesk and Marcellus, in `vendor`, keep their own licences, which are next to them.
