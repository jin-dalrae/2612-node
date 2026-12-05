# Santa Train on a Rainy Day

A holiday train rides through the Bay Area at blue hour in the rain. Through the window, the Bay (Golden Gate, Alcatraz's lighthouse, the SF skyline with the Transamerica Pyramid and Salesforce crown, the Bay Lights, ferries, fog over the hills, Caltrain catenary poles) streams through a **hyperbolic** view: the ride is a hyperbolic translation, so the scenery flows out of one ideal point and into another forever. Raindrops on the glass refract the view upside-down and glow like glass ornaments; drops swell and fall from the tips of the Christmas bulbs.

- **Circular LEDs (1920×1904):** a porthole with a pine wreath and bow. The glass is a Poincaré disk.
- **Ceiling LED (3840×1600):** a vista-dome glass roof with garlands. The view is the upper half-plane, so the horizon arches overhead as a geodesic.

Everything is one procedural fragment shader: [`shaders/santa_train.glsl`](shaders/santa_train.glsl).

## Uniforms
| Uniform | Meaning |
| --- | --- |
| `iTime` | seconds |
| `uMode` | `0` circular LED, `1` ceiling LED |
| `uTravel` | distance along the track; integrate the speed (≈0.18/s) so speed changes don't jump |
| `uRain` | 0–1 rain on the glass |
| `uAudio` | 0–1 audio level: bulbs, Bay Lights, Salesforce crown and ornament drops respond |
| `uBright` | exposure (1 = default) |

## TouchDesigner
1. `python3 tools/build_td.py` regenerates [`td/santa_train_td.frag`](td/santa_train_td.frag) after shader edits (the committed copy is current).
2. In TouchDesigner's Textport run `p = '<path>/santa-train/td/setup_santa_train.py'; exec(open(p).read(), dict(globals(), __file__=p))`. It creates `controls` (speed / rain / audio / bright), a `travel` Speed CHOP, the shader Text DAT (synced to the file, so edits hot-reload), and GLSL TOPs `ceiling`, `circle_left`, `circle_right`.
3. Manual alternative: GLSL TOP → Pixel Shader = a Text DAT with `santa_train_td.frag`; Output Resolution custom; Vectors page: `iTime`=`absTime.seconds`, `uMode`, `uTravel`, `uRain`, `uAudio`, `uBright`.
4. Audio: Audio Device In CHOP → Analyze (RMS) → Math (range to 0–1) → reference it in `uAudio`.

If 60 fps is tight on the M4, render at ~0.55× (2112×880 / 1056×1048) and scale up, as in the project README.

## Preview and offline renders
- Browser: `python3 -m http.server 8642` in this folder, open `http://localhost:8642/web/`. URL params: `?mode=1&scale=0.55&rain=0.7&t=40&clean`.
- Video backup: `python3 tools/render.py video --mode ceiling --seconds 60 --fps 30 --out ceiling.mp4` (needs `pip install moderngl numpy pillow` and ffmpeg). `still` renders a PNG.
