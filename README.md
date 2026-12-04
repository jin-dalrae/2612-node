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

