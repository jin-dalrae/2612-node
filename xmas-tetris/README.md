# Cushion Tetris 3D

A 3D Tetris visual for the two circle LEDs: a 10×10 well of bubbly, cushiony pieces in Christmas colors, seen as two orthographic views (no perspective). The left view shows the X·Y plane (looking along −Z) and the right view shows the Z·Y plane (looking along −X).

There is no score and no randomness. One choreographed run of 136 pieces plays in order, and a piece drops every 5 s with gravity. Each piece lands with a damped spring that travels down into the cushions underneath. The back of the well recedes into depth fog.

| Stage | Pieces | What happens |
| --- | --- | --- |
| 1 | 1–25 | A full floor is laid and clears. |
| 2 | 26–75 | A floor with two 2×2 windows, then a full plane on top that clears. The windows are filled with gold pieces, so the floor clears too. |
| 3 | 76–136 | Four 2-high tiers stack into a stepped tree, and a gold star piece pokes through the sky line. |

When the star breaks the sky line, the run ends. All cushions pop in a sparkle burst and the run restarts from stage 1. At 5 s per piece, a run lasts about 11.5 minutes.

## Run

```sh
cd xmas-tetris
npm install
npm run dev     # http://localhost:5173
npm run build   # tsc + vite build into dist/
npm run sim     # checks every step lands where planned and lists the plane clears
```

The default page draws both views as squares side by side. For two 1:1 circle LEDs, open the page at 2:1 (e.g. 3840×1920 in a TouchDesigner Web Render TOP) with `?clean` and crop the halves. `?view=xy` or `?view=yz` draws a single view full screen, but separate pages are not synced.

| Query | Default | Effect |
| --- | --- | --- |
| `interval` | `5` | Seconds between pieces. |
| `speed` | `1` | Time scale for the whole run. |
| `start` | `0` | Jump ahead by placing the first N steps instantly (e.g. `135` = just before the star). |
| `view` | both | `xy` or `yz` for a single view. |
| `clean` | off | Hide the labels and key hints. |

| Key | Action |
| --- | --- |
| Space | Pause |
| R | Restart the run |
| F | Fullscreen |
| H | Toggle labels |

## Code

- `src/game.ts`: the board (sky line `H = 10`, storage `HS = 14` so the star can poke through), the 8 pieces and their 3D orientations, and plane clears.
- `src/script.ts`: builds the run. Each region is exact-covered in reading order (bottom-up, back-to-front, left-to-right) with pieces that can drop straight from the sky.
- `src/main.ts`: three.js scene, the two orthographic cameras, gravity drop, damped landing springs, plane pops, snow, sparkles and fairy lights.
