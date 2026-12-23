# AI Hand Particles

[![Deploy demo](https://github.com/lasitha-theWolf/Ai-hand-particles/actions/workflows/deploy.yml/badge.svg)](https://github.com/lasitha-theWolf/Ai-hand-particles/actions/workflows/deploy.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

Move 262,144 particles with your bare hands. All you need is a webcam and a browser.

![Particles stretching between two hands, a galaxy, a nebula, and a hand made of particles](docs/demo.webp)

Built with React, TypeScript, WebGL2 and [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker). Your camera video is processed on your own computer and is never uploaded.

**[Try it live](https://lasitha-thewolf.github.io/Ai-hand-particles/)**

## Run it

You need [Node.js](https://nodejs.org) 22.12 or newer.

```bash
git clone https://github.com/lasitha-theWolf/Ai-hand-particles.git
cd Ai-hand-particles
npm install
npm run dev
```

Open the address it prints, press **Start camera**, and hold your hand 40 to 80 cm from the webcam in good light. It needs internet when it starts, to load the hand model.

Don't want to install anything? Download [`standalone/index.html`](standalone/index.html) and open it in Chrome or Edge. It is the same idea in a single file, without React.

## Controls

| Hand | What it does |
| --- | --- |
| Open palm | Pushes the particles away |
| Pinch (thumb and index finger) | Pulls them in |
| Two hands, moving apart | Stretches the shape |
| Fist, held for about half a second | Next world |

Keys 1 to 4 pick a world: Sphere, Galaxy, Nebula, Your hand. No webcam? Press **Try with the mouse**, and hold the button to pinch.

## How it works

1. **Track.** MediaPipe finds 21 points in 3D on each hand, in every camera frame.
2. **Read the gesture.** `HandForces` turns those points into a push, a pull or a stretch. It measures in palm lengths, so it works at any distance.
3. **Simulate.** Positions and velocities live in two textures. A fragment shader reads one pair and writes the next, one pixel per particle.
4. **Draw.** Every particle is a point of light added to the picture, followed by two sizes of glow.

React handles the screens and buttons. The animation loop runs outside React, so it never waits for a render. Slower computers drop to fewer particles by themselves.

```text
src/
  engine/
    ParticleEngine.ts   simulation and drawing
    shaders.ts          the GLSL
    HandForces.ts       hand points -> forces and gestures
    worlds.ts           names and colours
  hooks/
    useHandTracker.ts   webcam and MediaPipe
    useMouseHand.ts     the mouse as a hand
    useParticleEngine.ts
  components/           start screen and controls
```

## Browser support

It needs WebGL2 with float textures, and camera access over https or on localhost. Tested in Chrome on Windows. Chrome and Edge on a computer with a graphics card work best.

| Problem | Try this |
| --- | --- |
| The camera is blocked | Allow it in the address bar, then press **Start camera** again |
| It runs slowly | On a laptop with two graphics cards, set the browser to the fast one in your system's graphics settings |
| Your hand isn't found | Add light, face your palm to the camera, and keep the whole hand in the picture |

## Make it yours

- **Colours:** `PALETTE` in `src/engine/worlds.ts`
- **Shapes:** the `home()` function in `src/engine/shaders.ts` says where each particle wants to be
- **Number of particles:** `GRIDS` in `src/engine/ParticleEngine.ts` (512 means 512 x 512)
- **Gestures:** `src/engine/HandForces.ts`, with tests in `HandForces.test.ts` (`npm test`)

## Put your own copy online

Push to a GitHub repo, then set **Settings > Pages > Source** to **GitHub Actions**. Every push to `main` tests, builds and publishes it. Camera access needs https, which GitHub Pages gives you.

## Contributing

Issues and pull requests are welcome. Please run `npm test` and `npm run build` before you open a pull request.

## License

[MIT](LICENSE). MediaPipe is by Google, under the Apache 2.0 license.
