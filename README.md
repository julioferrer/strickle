# Strickle

**There is a chord inside every bell.** A scrolling story about why bells sound the way they do, for curious people with no physics background, and a workshop where you can make your own.

- [The story](https://julioferrer.github.io/strickle/)
- [The workshop](https://julioferrer.github.io/strickle/strickle.html)

![A bronze bell in a dim cathedral](card.png)

Every sound is worked out in your browser from the shape of the metal. Nothing is recorded. Pick a chord and the computer bends the wall of the bell until one blow rings it.

Each page is a single file that loads nothing else: no trackers, no cookies, no server. Tested in current Chrome and Firefox, and in Safari's engine.

## What came before

Working out a bell's sound from its shape is not new. Perrin, Charnley and dePont studied the vibrations of an English church bell this way in 1983. In the 1980s Schoofs and colleagues in Eindhoven used a computer to design a bell with a major third, and it was cast. McLachlan and Hasell later designed other unusual bells in Australia. What this project adds is doing it live in a browser, in both directions, for a chord you choose. The papers are linked at the end of the story.

## How far to trust it

- A separate 3D program agrees with the notes to within a twentieth of a semitone.
- Against the first ten notes of a real English church bell, the typical gap is about 5%, a little under a semitone. The shape came from a published drawing, which may be part of the reason.
- Two values are matched to real bells, not worked out: how fast bronze soaks up sound, and how softly the clapper lands. The church echo in the story is made up.
- None of these bells has been cast. What they ring is a prediction.

The source code is on the [main branch](https://github.com/julioferrer/strickle), under the MIT licence.

The pages include Three.js and the typefaces Hanken Grotesk and Marcellus; their licences are in [LICENSES.txt](LICENSES.txt).
