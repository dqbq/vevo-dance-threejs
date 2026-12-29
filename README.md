# VEVO Dance — Three.js

30-second beat-synced 3D dance animation (720x1280 stage, rendered video 1080x1920),
built with Three.js. Every component is a separate file:

| File | Component |
| --- | --- |
| `index.html` | Page shell, loads components in order |
| `css/style.css` | Page styling |
| `js/vendor/three.min.js` | Three.js (vendored, MIT) |
| `js/sync-data.js` | Beat onsets + loudness levels analysed from the track |
| `js/scene.js` | Renderer, scene, camera, lights |
| `js/stage.js` | Stage floor, neon ring, grid |
| `js/backdrop.js` | Equalizer bars + particles |
| `js/dancer.js` | Dancer character (body, head, arms, legs, skirt) |
| `js/animation.js` | Choreography — `draw(t)`, beat-synced, 4 sections |
| `js/audio.js` | Song player — 30s audio, dance syncs to it |
| `assets/vevo-30s.mp3` | 30-second song audio |
| `js/main.js` | 30-second loop |

Open `index.html` in a browser (or the GitHub Pages site) and the dance loops.
Press **Gan chalao** on the page and the 30-second song
(`assets/vevo-30s.mp3`) plays in the HTML, looped, with the dance synced to it.
`js/sync-data.js` holds the analysed beat/level data the choreography syncs to.
