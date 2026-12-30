# Lily Gallery

Youli Pan's digital-art site: a glass 3D lily that blooms as you scroll, grows into a garden, then two galleries. See `HANDOFF.md` for the design brief.

## Run it

```bash
npm install
npm run dev
```

Then open http://localhost:5173. The page reloads whenever a file changes.

- `http://localhost:5173/?debug` shows the lily only: orbit with the mouse, each part in its own colour, a bloom slider, and toggles for glass, labels and hinge points.
- `npm run build` makes the production site in `dist/` (for Vercel).

## Files

- `index.html`: page markup (nav, hero, story lines, galleries, about, contact, footer); `side/`: one page per side project
- `src/style.css`: all styles
- `src/lily.js`: three.js scene, the lily model, glass material and bloom hinges
- `src/scroll.js`: render loop, Lenis smooth scroll and the GSAP scroll story
- `src/tiles.js`: gallery tile data: add new pieces and projects here
- `src/debug.js`: the `?debug` inspector
- `public/models/`: the flower, its leaves and the seed, packed for the web. Run any new model through `node tools/shrink_models.mjs <in.glb> <out.glb>` first
- `blender/`, `tools/`: the working files and scripts the models and pictures were made with (not published)

## Tuning the bloom

At the top of `src/lily.js`:

- `ROLES` tags parts as `stamen`, `base` or `inner`. Every other part is an outer petal.
- `BUD_LEAN` sets how tightly petals close in the bud (radians from the flower's axis).
- `FOLD_EXTRA` holds per-part tweaks, e.g. `{ 0: 0.3 }` folds part 0 a further 0.3 rad.
