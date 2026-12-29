# Numbling Rush

**Play it: https://arthurpham.github.io/numbling-rush/**

A 3D maths adventure for kids of about 5 to 11. Run with a growing crowd of creatures, pick the door with the right answer, build
bridges to an exact total, beat bosses, and hatch and collect 54 creatures. It runs in a web browser on a computer or a tablet.

- **It finds each player's level** in the first questions, then moves forward or back across 64 skills, from counting to fractions
  (kindergarten to about grade 5). It aims for about 8 right answers in 10.
- **Mistakes teach.** A picture and a method show, there is no timer, and missed facts come back later.
- **A grown-ups page** shows what each player knows, what is worth practising together, and how to back up a save.
- **Private.** No accounts, ads, tracking or network calls. Up to six players are saved in the browser, on the device.

It has been tested with simulated children and a robot player, not yet in a study with real ones.

## Controls
Arrow keys, mouse or touch to move and choose, Space to jump, Esc to pause, R to hear the question again, M to mute.

## Working on it
Needs Node only; there is nothing to install.

    ./build.sh                                  # tests the learning engine, builds the website in dist/
    ./deploy.sh                                 # builds, then publishes dist/ on GitHub Pages (the gh-pages branch)
    node test/play.js test/game.test.js shots   # drives the real game; needs playwright-core and Chromium, takes ~6 minutes

| File | What it holds |
|---|---|
| `src/engine.js` | skills, questions, explanations, how it adapts |
| `src/run.js` | the run: doors, chests, bridges, chases, bosses |
| `src/ui.js`, `src/visuals.js` | saves and screens, maths pictures |
| `src/gfx.js`, `src/audio.js` | worlds and creatures, sound |
| `src/main.js`, `src/style.css` | input and loop, layout |

## Credits
[three.js](https://threejs.org) (MIT) and the [Fredoka](https://fonts.google.com/specimen/Fredoka) typeface (SIL Open Font License). See `licenses/`.
