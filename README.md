# 2612-node

Audio-Visual Art project for **Human in the Loop @ NODE** (Dec 4–6, 2026 · 180 University Ave, Palo Alto).

## Concept Direction
- **Track:** Audio-Visual Art — **The NODE** (1,000 sq ft central immersive room with controlled lighting & integrated spatial audio)
- **Visual Style:** Zach Lieberman–inspired real-time GLSL shader animation built with **openFrameworks** (SDF contours, organic ribbons, ping-pong FBO feedback, tactile grain)
- **Sound:** Eastern traditional virtual instruments (Gayageum / Daegeum / Jing) mapped via MIDI/OSC and real-time audio analysis

## Target Display Specs — The NODE
| Surface | Hardware | Physical Size | Native Resolution | Brightness |
| :--- | :--- | :--- | :--- | :--- |
| **Overhead Ceiling LED** | Planar CarbonLight 1.5 | 19.7 × 8.2 ft | `3840 × 1600` (2.4:1) | 800 nits |
| **Circular LED × 2** | Planar DirectLight Pro 1.2 | 6.56 ft Ø each | `1920 × 1904` (1:1 circle) | 2,000 nits |

## Schedule (Dec 4–6, 2026)
- **Fri Dec 4:** 6:00pm check-in → 6:30pm kickoff → 7:15pm–10:00pm build
- **Sat Dec 5:** 12:00pm–10:00pm build
- **Sun Dec 6:** 10:00am doors → **11:00am submission** → judging → 3:00pm public showcase

## Compute & Lightweight Text → 3D → openFrameworks Pipeline (Apple M4 · 16GB)
- **Real-time Render Scale (~0.55×):** Ceiling `1920×800` + Circular `1024×1024 × 2` (~3.64M px total, under half of 4K) to maintain 60fps on M4 GPU while keeping virtual instruments lightweight in CPU/RAM.
- **2-Stage Architecture:** Decouple lightweight local 3D generation (MLX / ComfyUI Headless API) from real-time openFrameworks 60fps shader rendering & audio-reactive animation via hot-reload + OSC.
- **Candidate Open-Source Pipelines:**
  1. `mflux` (FLUX.schnell 4-bit MLX) + `Depth Anything V2 Small` → RGB+Depth → `ofVboMesh` + GLSL displacement/particles (~3–5s)
  2. `mflux` + Apple `SHARP` (`ComfyUI-Sharp` / `ml-sharp`) → `.ply` 3D Gaussian Splat → `ofVboMesh` custom point/ribbon shader (~6–12s)
  3. `ComfyUI --lowvram` + `Rembg` + `TripoSR` / `Hi3D MLX (INT4)` → `.glb`/`.obj` → `ofxAssimpModelLoader` (~15–40s)
  4. `mlx-lm` (3B–7B 4-bit) → 3D Raymarching GLSL SDF / uniform presets → instant `ofShader` hot-reload (~1–2s)

## Rainlight Express prototype

`apps/rainlightOptics/` is an openFrameworks study of the train's glass. It includes a 1920×800 ceiling preview and a side window with a dim cabin silhouette, passing city lights, a magnified live droplet, and a wiper sweep.

### Run on macOS

Use the project's openFrameworks SDK in `vendor/of`, or extract the [macOS release](https://openframeworks.cc/download/) and pass its path as `OF_ROOT`. With Xcode selected, run from the checkout root.

```sh
make -C apps/rainlightOptics Release
make -C apps/rainlightOptics RunRelease
```

The release's [Project Generator](https://openframeworks.cc/setup/xcode/) can also import `apps/rainlightOptics/` and generate a macOS Xcode project with the supplied `src/` and `bin/data/`.

| Key | Preview control |
| --- | --- |
| `1` / `2` | Ceiling / side window |
| `B` | Baseline / glass |
| `G` | Trigger the NASA gong's visual envelope |
| `W` | Sweep the side window once and return to the parked position |
| `H` | Toggle the side-window optics HUD |
| `P` | Toggle the far-distance scale in both views |
| `[` / `]` | Change the ray incidence angle |
| Space / `F` | Pause / fullscreen |

### Render structure

- `ofApp` owns the preview clock, pass order, and cue triggers. The gong envelope reaches its peak at 0.25 s and settles by 1.60 s. The current trigger is silent.
- `world.frag` gives distant branches and buildings a larger apparent size using `1 / (1 - 0.70 * depth)` for depth from near (0) to far (1). Distant layers still move more slowly. The depth scale applies to the scenery before it reaches the glass.
- `GlassRenderer` draws moving branches or city lights into the scene FBO. The separate rain FBO stores the signed bend vector in RG, wet coverage in B, and the streak or wiper-residue marker in A. Both buffers use normalized `GL_TEXTURE_2D` sampling.
- `glass.frag` passes dry pixels through directly. Normal droplets bend the scene sample and split RGB slightly. Only the wet streak mirrors sampling across its local centerline during the gong. The side-window wiper reduces the wet coverage on its path, smears light tangentially at the residual edge, and lets the wetness rebuild over time.
- `DropOptics` traces a normalized air–water sphere at seven visible wavelengths. The HUD labels the incidence angle and shows direct transmission toward a focus and a second path with one internal reflection. The live magnified miniature uses a screen-space approximation of inverted projection. The spherical ray diagram and the real-time compositor have separate models. [Geometric optics and dispersion](https://people.csail.mit.edu/fredo/comp-photo-book/02-fundamentals-01-light-and-physics.html)

The ceiling stays text-free. The visual study uses procedural scenery and leaves the 12-cue route, synchronized side cameras, audio, and venue mapping for the exhibition build.


## Web app (exhibition build)

`web/` is a browser version of Rainlight Express for the three NODE surfaces. It loads the same `world.frag`, `rain.frag`, and `glass.frag` from `apps/rainlightOptics/bin/data/shaders/` and runs them in WebGL2. Audio is synthesized with Web Audio: a rain bed, Jing gong, Gayageum plucks, and Daegeum breaths.

```sh
cd web
npm install
npm run dev      # http://localhost:5173
npm run build    # static output in web/dist
```

The control page (`/`) opens each surface in its own window. It plays the audio and sends cues to all windows over `BroadcastChannel`, so the windows must share one browser profile on one machine.

| Surface | URL | Render size |
| --- | --- | --- |
| Glass roof | `/display.html?surface=ceiling` | 1920 × 800 |
| Circle 1 | `/display.html?surface=circle-1` | 1024 × 1024, barrel warp |
| Circle 2 | `/display.html?surface=circle-2` | 1024 × 1024, barrel warp |

The circles render the full square, and the round LED edge crops it. `?warp=0.38` sets the warp strength (`0` turns it off).

| Key | Action (control or any display) |
| --- | --- |
| `G` | Gong (sound plus the visual envelope) |
| `W` | Wiper sweep |
| `B` | Glass on / off |
| `F` | Fullscreen (display windows) |
