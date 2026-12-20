import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrubLine, playOnEnter, playNow } from './reveal.js';
import { createHeroArt } from './heroArt.js';

// Where the flower sits in each part of the page. The text never sits on top of the flower:
// on wide screens the flower moves beside the text, on phones it sits below it.
//   orbit: camera angle (0 = facing the flower, 1.57 = side on)   camR: distance (bigger = smaller flower)
//   sx/sy: flower's offset from the screen centre, as a fraction of the viewport (+x right, +y down)
const WIDE = {
  // fully open, large, face tilted up toward the viewer, above the name
  hero:    { bloom: 1, orbit: 0.3, camR: 5.0, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.13 },
  story1:  { bloom: 0.72, orbit: 0.7, camR: 5.4, camY: 1.0, tilt: 0.42, sx: 0.22, sy: 0 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 5.6, camY: 0.8, tilt: 0.22, sx: 0.22, sy: 0 },
  story3:  { bloom: 0, orbit: 1.25, camR: 5.8, camY: 0.7, tilt: 0.08, sx: 0.22, sy: 0 },  // closed bud, side on
};
// Background mood per chapter: the colour of the soft glow behind the flower (RGB, kept dark).
const MOOD = {
  hero:   { gr: 34, gg: 31, gb: 60 },  // silver-lilac
  story1: { gr: 46, gg: 34, gb: 24 },  // warm champagne
  story2: { gr: 50, gg: 22, gb: 40 },  // rose
  story3: { gr: 14, gg: 24, gb: 50 },  // night blue, for the quiet bud
};
const NARROW = {
  hero:    { bloom: 1, orbit: 0.3, camR: 7.2, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.15 },
  story1:  { bloom: 0.72, orbit: 0.7, camR: 9.5, camY: 1.0, tilt: 0.42, sx: 0, sy: 0.18 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 9.5, camY: 0.8, tilt: 0.22, sx: 0, sy: 0.18 },
  story3:  { bloom: 0, orbit: 1.25, camR: 9, camY: 0.7, tilt: 0.08, sx: 0.05, sy: 0.18 },
};

// Site mode: render loop, smooth scroll, and the scroll story that drives the lily.
export function startSite(lily, { reduce }) {
  const { scene, cam, renderer, flower, state } = lily;
  gsap.registerPlugin(ScrollTrigger);
  const P = matchMedia('(min-width: 900px)').matches ? WIDE : NARROW;
  for (const k of Object.keys(MOOD)) { Object.assign(WIDE[k], MOOD[k]); Object.assign(NARROW[k], MOOD[k]); }
  Object.assign(state, P.hero);
  const heroArt = createHeroArt(lily, { reduce });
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
    heroArt(t, scrollY / innerHeight);
    lily.updatePetals?.(t, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight));
    cam.position.set(Math.sin(state.orbit) * state.camR, state.camY, Math.cos(state.orbit) * state.camR);
    cam.lookAt(state.lookX, state.lookY, 0);
    // shift the picture so the flower lands at (sx, sy) on screen without changing the camera angle
    const w = innerWidth, h = innerHeight;
    cam.setViewOffset(w, h, -(state.sx + slide.away * AWAY.x) * w, -(state.sy + slide.away * AWAY.y) * h, w, h);
    // glow sits behind the flower and fades away with it on the way to the gallery
    lily.setMood(state.gr, state.gg, state.gb, 0.5 + state.sx + slide.away * AWAY.x, 0.5 + state.sy + slide.away * AWAY.y, 1 - slide.away);
    renderer.render(scene, cam);
    requestAnimationFrame(frame);
  })();

  if (!reduce) {
    const lenis = new Lenis({ lerp: 0.08 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((x) => lenis.raf(x * 1000));
    gsap.ticker.lagSmoothing(0);
  }
  const scrub = reduce ? true : 1.2;

  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', endTrigger: '#story-end', end: 'bottom bottom', scrub } })
    // explicit start values, so reloading mid-page or scrolling back up always lands on the right pose
    .fromTo(state, { ...P.hero }, { ...P.story1, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story1 }, { ...P.story2, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story2 }, { ...P.story3, duration: 1, immediateRender: false });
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
  gsap.utils.toArray('.line').forEach((el) => scrubLine(el, { reduce }));
  playNow(document.querySelector('.tag'), { reduce, delay: 0.5 });
  gsap.utils.toArray('.head h2, .head p, .about blockquote, .contact .big').forEach((el) => playOnEnter(el, { reduce }));
  gsap.utils.toArray('.card').forEach((el, i) => gsap.from(el, {
    opacity: 0, y: 40, duration: 0.8, delay: (i % 3) * 0.08, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' },
  }));
  gsap.from('.word span', { yPercent: 30, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out' });
}
