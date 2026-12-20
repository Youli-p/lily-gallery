# Lily Gallery: handoff

Personal digital-art website for **Youli Pan** (senior product designer, Vancouver). It's separate from her professional portfolio (https://youlipan.framer.website), and the portfolio links to it as "Gallery".

## Goal
A simple site with a strong visual identity: name, short self-intro, contact, and two galleries, **Digital Art** (videos, animations, images) and **Side Projects**. The 3D lily is the central object.

## Decisions so far
- **Layout reference:** https://qart.gallery/ for the first screen and structure: dark grid-paper background, a large name wordmark, artwork floating behind it, a minimal top nav, two "doors" set in mixed type (*.Digital Art* in italic serif, **.Side Projects** in bold sans), numbered sections [01]–[04] and a full footer.
- **Scroll reference:** https://storytelling.noomoagency.com/ for the story: scrolling moves the camera around and into the flower while short poetic lines fade in.
- **Flower motion reference:** Veldara (a Blink-hosted landing page). A translucent flower on a black starfield **bursts open and folds its petal layers back** as you scroll, with loose petals drifting past.
- **Theme:** dark, near-black (#07070c / #040408), with a starfield.
- **Petal look:** translucent and glassy. The outer petals are about 20–35% opaque, with a pale lavender tint, high gloss, crisp reflections, and the petals behind visible through them. The inner center is denser, pinker pearl. Earlier mood brief: crystal-like glass in a pastel palette (lavender, periwinkle, icy blue, soft pink, muted violet), soft cinematic light. **No heavy bloom glow or rainbow iridescence.** She asked to remove those "stunning" effects.
- **Model:** `public/models/white_lily.glb`, made in Tripo3D. It is **segmented into 18 parts** (`tripo_part_0` … `tripo_part_17`), so each part can be hinged to animate bloom and retract. In Blender coordinates the flower faces −Y (in glTF/three.js, +Z). Bounds are about 1 unit.
- **Bloom story:** semi-closed bud at load → opens outer parts first, then inner, as you scroll through the story → folds back to a bud when the galleries start, with the flower sliding to one side → reverses when scrolling back up.
- **Galleries:** a clean grid of tiles; videos loop muted on hover and open full-screen with sound on click. Tiles are placeholders for now (sample titles: Lost Blue-White Country, Yolo digital traveller, Godzilla Said, Baby Lamb, Glass Lily, Night Garden; side projects: Fragments, Answer-book Bottle, 哥斯拉说).
- **Fonts:** Instrument Serif (italic) + Outfit.
- **Contact links** (email, Instagram, Rednote) are still blank.

## Current state
- `prototype/index.html` is the last single-file prototype (three.js r169 from a CDN, GSAP ScrollTrigger, Lenis). In it the model was embedded as base64 to get around artifact limits. Load `public/models/white_lily.glb` directly instead.
- **Known problem:** the bloom hinge logic was never seen running. The first attempt crushed the meshes by calling `applyMatrix4` on quantized (meshopt) attributes. The second attempt (reparenting each part under a pivot with `attach()`) is untested. Pivot and axis directions for each part may be wrong. **Verify visually in the browser before tuning.**

## Suggested next steps
1. Scaffold Vite + three.js (plain JS or React Three Fiber) with GSAP + Lenis; deploy target is Vercel.
2. Load the segmented lily and **look at it**: log the part names and centers, and tag each part as outer petal, inner petal, stamen or stem.
3. Hinge each petal at its base, closest to the flower center, rotating toward or away from the flower axis. Tune the bud and open poses by eye.
4. Glass material: MeshPhysicalMaterial (transmission or alpha, low roughness, clearcoat, environment map). Keep a lighter fallback for mobile.
5. Build the QART-style page around it, then the galleries with real media.
6. Performance: compress the model (meshopt/Draco + KTX2/WebP), cap the pixel ratio on mobile, and show a still lily image while loading.

The Blender MCP (mcp-for-blender) is installed on this Mac, so model fixes can be done in Blender directly.
