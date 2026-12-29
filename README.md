# VEVO Dance — Three.js

A 30-second, beat-synced 3D dance film (9:16, 720×1280 design size) built with Three.js.
No build step, no modules — open `index.html` directly (works from `file://`).

Everything on screen is a pure function of the song time `t` (0–30 s loop), so any frame
can be rendered on demand — see **Rendering your own video** below.

## What is in it

| Area | What you get |
| --- | --- |
| Character | Toon-shaded cartoon dancer (inverted-hull outlines, 4-step gradient), skinned meshes built in code, face rig (eyes, brows, lids, mouth, blush, headset mic), articulated hands |
| Rig | 19-bone skeleton, analytic two-bone **IK** for the legs (feet lock to the floor) and arms, **FK** arm/torso/spine posing, IK/FK blending, hand aiming |
| Physics | Verlet hair chains (ponytail + side locks with shape memory and curl), skirt cloth (24×6, pinned to the hips) with body/leg collisions, all stepped deterministically at 120 Hz |
| Choreography | Keyframe tracks snapped to the detected onsets (96.5 BPM), 48-beat plan: step-touch, bounce, hip-hop, kicks, spins, grapevine, body wave, drop-low, jump, finale |
| Stage | Reflective deck (planar mirror), LED drum, LED video wall + columns driven by the spectrum, truss with 8 moving heads (volumetric beams + floor pools), lasers, speakers, confetti cannons, disco ball, crowd silhouettes, haze |
| Camera | 10-shot list cut to the song sections: crane establishing, low hero, close-up, profile, crane, dutch, rack focus, drop wide, orbit, hero end; handheld shake, kick punch-in, depth of field |
| Post | HDR pipeline → bloom → depth-of-field → final grade (ACES, lens distortion, chromatic aberration, vignette, grain, flash, titles, loop fade) |

## Files

| File | Component |
| --- | --- |
| `index.html` | Page shell, loads components in order |
| `css/style.css` | Page styling (player bar, tap-to-play card, cinema mode) |
| `js/vendor/three.min.js` | Three.js r186 + addons (vendored, MIT) |
| `js/sync-data.js` | Beat grid, onsets, loudness and 16-band spectrum analysed from the track |
| `js/rig.js` | Animation toolkit: easing, keyframe `Track`, two-bone IK, springs |
| `js/scene.js` | Renderer, camera, lights, the `BEAT` audio-sync helper, URL options |
| `js/dancer.js` | Character model, skeleton, face and hand rig |
| `js/physics.js` | Hair chains and skirt cloth (deterministic) |
| `js/stage.js` | Deck mirror, LED wall/drum/columns, truss, moving heads, lasers, crowd |
| `js/backdrop.js` | Arena dome, hanging lights, dust, fireworks |
| `js/fx.js` | Confetti, sparks, landing shockwaves, pyro |
| `js/animation.js` | Choreography (`pose(t)`) |
| `js/camera.js` | Shot list and camera motion |
| `js/post.js` | Bloom, depth of field, final composite and titles |
| `js/audio.js` | Song player UI (30 s loop, synced to the dance) |
| `js/main.js` | Frame loop, `draw(t)` / `SEEK(t)` render API |
| `assets/vevo-30s.mp3` | 30-second song |
| `tools/analyze_audio.py` | Regenerates `js/sync-data.js` from an audio file |

## Watching

Open `index.html` and press **▶ Gan shoho dekho** (or the play button) — the song plays
and the dance syncs to the audio clock. Without audio it loops silently.
Press **H** (or the *cinema* button, or add `?clean=1`) to hide the page UI.

## Rendering your own video

The page exposes a deterministic render API (no modules, all on `window`):

| Call | What it does |
| --- | --- |
| `SEEK(t)` | Reset the physics, re-simulate from the loop start to `t` (seconds) and draw frame `t`. Use this for random-access frames. |
| `draw(t)` | Draw frame `t`, stepping the physics forward from the last drawn time (fast for frames rendered in order). |
| `songTime()` | Current song time while the audio plays, otherwise `null`. |

Add `?still=1` to the URL to disable the live loop so only your calls draw frames.
Open the page with a viewport of the output size and set the resolution with `?pr=`
(pixel scale; `pr=1.5` on a 1080×1920 viewport gives a 1080×1920 frame, `pr=2` gives 1440×2560).
Each frame is complete when `draw`/`SEEK` returns, so a headless-browser capture is simply:

```js
await page.evaluate(() => SEEK(0));
for (let f = 0; f < 1800; f++) {            // 60 fps × 30 s
  await page.evaluate((t) => draw(t), f / 60);
  await page.screenshot({ path: `frames/${f.toString().padStart(5, '0')}.png` });
}
```

Then encode with ffmpeg, e.g. `ffmpeg -framerate 60 -i frames/%05d.png -i assets/vevo-30s.mp3 -c:v libx264 -crf 16 -pix_fmt yuv420p -c:a aac -shortest out.mp4`.

### URL options

| Option | Effect |
| --- | --- |
| `pr=<n>` | Canvas pixel scale (default: device pixel ratio, capped at 1.5) |
| `ss=<n>` | Extra supersampling of the 3D pass (default 1) |
| `still=1` | No live loop — frames only from `draw(t)` / `SEEK(t)` |
| `clean=1` | Hide the page UI |
| `nopost` / `nodof` / `nobloom` / `nobeams` | Disable post / depth of field / bloom / light beams |
| `hide=wall,col,haze,drum,beam,crowd,dust,hang,fw,mirror` | Hide named stage elements |

## Regenerating the sync data

`js/sync-data.js` is generated from the song. To use another track:

```
ffmpeg -v error -y -i song.mp3 -ac 1 -ar 44100 -f f32le song.f32
python3 tools/analyze_audio.py song.f32 .
```

The analyser estimates the BPM and beat phase, detects onsets and writes the spectrum bands,
kick/snare/hat envelopes and loudness levels used by the choreography, the LED wall and the lights.
