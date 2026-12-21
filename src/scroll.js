import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrubLine, playOnEnter } from './reveal.js';
import { createChains } from './chains.js';
import { createSeed } from './seed.js';
import { startMotionWall } from './motionWall.js';

// Where the flower sits in each part of the page. After Noomo, the story lines sit near the middle of the screen and
// the flower floats large above and behind them, drifting left and right from line to line.
//   orbit: camera angle (0 = facing the flower, 1.57 = side on)   camR: distance (bigger = smaller flower)
//   sx/sy: flower's offset from the screen centre, as a fraction of the viewport (+x right, +y down)
const WIDE = {
  // fully open, large, face tilted up toward the viewer, above the name
  hero:    { bloom: 1, orbit: 0.3, camR: 4.35, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.13 },
  story1:  { bloom: 0.72, orbit: 0.7, camR: 5.0, camY: 1.0, tilt: 0.42, sx: -0.14, sy: -0.15 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 5.1, camY: 0.8, tilt: 0.22, sx: 0.14, sy: -0.15 },
  story3:  { bloom: 0, orbit: 1.25, camR: 5.2, camY: 0.7, tilt: 0.08, sx: 0, sy: -0.16 },  // closed bud, side on
  // the bud turns to stand straight up, free of the chains, and blooms again (like Noomo's bird flying straight at you)
  rise:    { bloom: 1, orbit: 1.57, camR: 5.6, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.12, free: 1 },  // tipped a little toward you, so you see into the bloom
};
// Background mood per chapter: the colour of the soft glow behind the flower (RGB, kept dark).
const MOOD = {
  hero:   { gr: 34, gg: 31, gb: 60 },  // silver-lilac
  story1: { gr: 46, gg: 34, gb: 24 },  // warm champagne
  story2: { gr: 50, gg: 22, gb: 40 },  // rose
  story3: { gr: 14, gg: 24, gb: 50 },  // night blue, for the quiet bud
  rise:   { gr: 36, gg: 30, gb: 62 },  // lilac dawn
};
const NARROW = {
  hero:    { bloom: 1, orbit: 0.3, camR: 6.3, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.15 },
  story1:  { bloom: 0.72, orbit: 0.7, camR: 8.2, camY: 1.0, tilt: 0.42, sx: 0, sy: -0.17 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 8.2, camY: 0.8, tilt: 0.22, sx: 0, sy: -0.17 },
  story3:  { bloom: 0, orbit: 1.25, camR: 7.8, camY: 0.7, tilt: 0.08, sx: 0, sy: -0.17 },
  rise:    { bloom: 1, orbit: 1.57, camR: 8.4, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.15, free: 1 },
};

// Site mode: render loop, smooth scroll, and the scroll story that drives the lily.
export function startSite(lily, { reduce }) {
  const { scene, cam, renderer, flower, state } = lily;
  gsap.registerPlugin(ScrollTrigger);
  const P = matchMedia('(min-width: 900px)').matches ? WIDE : NARROW;
  for (const k of Object.keys(MOOD)) { Object.assign(WIDE[k], MOOD[k]); Object.assign(NARROW[k], MOOD[k]); }
  // the chains hold until the bud rises (free: 0 → 1)
  for (const p of [WIDE, NARROW]) for (const k of Object.keys(p)) p[k] = { free: 0, ...p[k] };
  Object.assign(state, P.hero);
  const chains = createChains(lily, { reduce });
  const seed = createSeed(lily);
  // seed scene: the flower shrinks away as the seed appears (size, seed), then the seed sprouts (grow)
  const morph = { size: 1, seed: 0, grow: 0 };
  const AWAY = P === WIDE ? { x: 0.75, y: 0 } : { x: 0, y: 0.85 };
  const slide = { away: 0 };

  lily.ready
    .then(() => document.body.classList.add('ready'))
    .catch((e) => { console.error('lily load failed', e); document.body.classList.add('ready'); });

  const clock = new THREE.Clock();
  (function frame() {
    const t = clock.getElapsedTime();
    lily.update?.(t);
    flower.rotation.set(-state.tilt, 0, 0); // tilt the face up (scroll-driven only; no idle rotation)
    flower.scale.setScalar(Math.max(1e-3, morph.size)); // shrinks away in the seed scene
    cam.position.set(Math.sin(state.orbit) * state.camR, state.camY, Math.cos(state.orbit) * state.camR);
    cam.lookAt(state.lookX, state.lookY, 0);
    lily.updatePetals?.(t, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), Math.min(1, scrollY / innerHeight));
    // shift the picture so the flower lands at (sx, sy) on screen without changing the camera angle
    const w = innerWidth, h = innerHeight;
    cam.setViewOffset(w, h, -(state.sx + slide.away * AWAY.x) * w, -(state.sy + slide.away * AWAY.y) * h, w, h);
    // glow sits behind the flower and fades away with it on the way to the gallery
    lily.setMood(state.gr, state.gg, state.gb, 0.5 + state.sx + slide.away * AWAY.x, 0.5 + state.sy + slide.away * AWAY.y, 1 - slide.away);
    chains(t, flower.visible ? (1 - slide.away) * (1 - state.free) : 0); // the chains fall away as the bud rises
    seed(t, { x: state.sx + slide.away * AWAY.x, y: state.sy + slide.away * AWAY.y, show: flower.visible ? morph.seed : 0, grow: morph.grow });
    lily.render();
    requestAnimationFrame(frame);
  })();

  if (!reduce) {
    const lenis = new Lenis({ lerp: 0.08 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((x) => lenis.raf(x * 1000));
    gsap.ticker.lagSmoothing(0);
    // the page stays put while the artwork viewer is open
    addEventListener('viewer', (e) => (e.detail.open ? lenis.stop() : lenis.start()));
  }
  const scrub = reduce ? true : 1.2;
  // the seed scene stays on screen for this much extra scroll while the sprout grows (made first: it shifts the
  // positions of everything after it)
  const SEED_HOLD = '+=80%';
  ScrollTrigger.create({ trigger: '#story-seed', start: 'top top', end: SEED_HOLD, pin: true });

  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', endTrigger: '#story-rise', end: 'bottom bottom', scrub } })
    // explicit start values, so reloading mid-page or scrolling back up always lands on the right pose
    .fromTo(state, { ...P.hero }, { ...P.story1, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story1 }, { ...P.story2, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story2 }, { ...P.story3, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story3 }, { ...P.rise, duration: 1, immediateRender: false });
  // Seed scene (after Noomo's bird becoming the fur), as one continuous move while the scene scrolls in: the
  // risen bloom folds its petals back in, then shrinks into its heart, and the seed swells out of that same spot
  // as the flower fades (the two overlap, so there's never an empty frame) and drops to rest above the question.
  // Then the scene holds (pinned) while the seed sprouts, and moves on to Digital Art.
  gsap.timeline({ scrollTrigger: { trigger: '#story-seed', start: 'top bottom', end: 'top top', scrub } })
    .fromTo(state, { bloom: 1 }, { bloom: 0, duration: 0.5, ease: 'power1.inOut', immediateRender: false }, 0)
    .fromTo(morph, { size: 1 }, { size: 0, duration: 0.55, ease: 'power2.in', immediateRender: false }, 0.3)
    .fromTo(morph, { seed: 0 }, { seed: 1, duration: 0.55, ease: 'power2.out', immediateRender: false }, 0.45);
  gsap.fromTo(morph, { grow: 0 }, { grow: 1, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#story-seed', start: 'top top', end: SEED_HOLD, scrub } });
  // the glow turns a deep green for new growth
  gsap.fromTo(state, { ...MOOD.rise }, { gr: 12, gg: 34, gb: 32, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#story-seed', start: 'top bottom', end: 'top top', scrub } });
  // Approaching Digital Art the flower slides out of view, away from the text (right on wide screens, down on
  // phones). This uses its own value (`away`), so it never fights the story timeline over the flower's pose.
  gsap.to(slide, { away: 1, ease: 'power1.in', scrollTrigger: { trigger: '#art', start: 'top bottom', end: 'top 30%', scrub } });
  // From Digital Art onward the flower is not shown at all (it comes back if you scroll up again).
  ScrollTrigger.create({
    trigger: '#art', start: 'top 30%',
    onEnter: () => { flower.visible = false; },
    onLeaveBack: () => { flower.visible = true; },
  });

  // Words blur in one by one (and blur out again on the story lines).
  // the seed's question arrives as the scene scrolls in, holds through the pinned sprouting, then leaves with it
  const seedLine = { trigger: '#story-seed', start: 'top 75%', end: () => `+=${innerHeight * 2.2}`, hold: 1.3 };
  gsap.utils.toArray('.line').forEach((el) => scrubLine(el, { reduce, range: el.closest('#story-seed') ? seedLine : undefined }));
  gsap.utils.toArray('.story-sub, .head h2, .head p, .mw-head h2, .mw-sub, .about blockquote, .contact .big').forEach((el) => playOnEnter(el, { reduce }));
  startMotionWall({ reduce });
  gsap.utils.toArray('.card').forEach((el, i) => gsap.from(el, {
    opacity: 0, y: 40, duration: 0.8, delay: (i % 3) * 0.08, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' },
  }));
  gsap.from('.word span', { yPercent: 30, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out' });
}
