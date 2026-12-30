import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrubLine, scrubChapter, playOnEnter, scrubFinale } from './reveal.js';
import { createChains, chainSway } from './chains.js';
import { createSeed } from './seed.js';
import { createDust } from './dust.js';
import { createGarden } from './garden.js';
import { createLight } from './light.js';
import { startMotionWall } from './motionWall.js';
import { createJump, land } from './jump.js';

// Where the flower sits in each part of the page. After Noomo, the story lines sit near the middle of the screen and
// the flower floats large above and behind them, drifting left and right from line to line.
//   orbit: camera angle (0 = facing the flower, 1.57 = side on)   camR: distance (bigger = smaller flower)
//   sx/sy: flower's offset from the screen centre, as a fraction of the viewport (+x right, +y down)
const WIDE = {
  // fully open, large, face tilted up toward the viewer, above the name
  hero:    { bloom: 1, orbit: 0.3, camR: 4.35, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.13 },
  story1:  { bloom: 0.72, orbit: 0.7, camR: 5.0, camY: 1.0, tilt: 0.42, sx: 0, sy: -0.12 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 5.1, camY: 0.8, tilt: 0.22, sx: 0, sy: -0.12 },
  story3:  { rhythm: 1, bloom: 0, orbit: 1.25, camR: 5.2, camY: 0.7, tilt: 0.08, sx: 0, sy: -0.12 },  // closed bud, side on
  // the bud turns to stand straight up, and blooms again (like Noomo's bird flying straight at you)
  rise:    { bloom: 1, orbit: 1.57, camR: 5.6, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.12 },  // tipped a little toward you, so you see into the bloom
};
// The last words: after the thoughts the seed grows back into the flower, which stands upright on its stem and
// turns round it as you scroll (after Veldara) through the closing line.
//   sy: where it grows (the seed's own spot)   rise: how far it lifts as it grows, to clear the text below
//   centre: how far the seed has come down by then, toward the middle, between the thoughts
const REGROWN = {
  wide:   { orbit: 1.57, camR: 5.0, camY: 1.72, sy: 0.05, rise: 0.24, centre: 0.24 },
  narrow: { orbit: 1.57, camR: 8.2, camY: 2.37, sy: -0.15, rise: 0.1, centre: 0 }, // phones: it stays put, above the thoughts
  turns: 1.6, // how many times it turns, from the bud to Digital Art
  // its stem in the flower's own space (measured on the model: a point on it, and the way up), stood upright on screen,
  // leaning a touch toward you; the bloom's height above that point is what sits at `sy`
  foot: new THREE.Vector3(0.05, 0, 0.12), up: new THREE.Vector3(-0.34, 0.42, 0.84).normalize(),
  stand: new THREE.Vector3(0.2, 1, 0).normalize(), height: 0.98,
};
// On to Digital Art, after "they invite us inside": the camera rises over the flower and moves in to its heart, a soft
// light closes over it (light.js), and the wall opens out of the same spot.
const ENTER = {
  wide:   { camR: 0.95, camY: 2.3, y: 0.02 },
  narrow: { camR: 1.5, camY: 3.4, y: -0.02 },
};
// The guiding light (light.js) in each chapter: gl how bright, gw how wide. It closes in with the constraints and
// opens as the flower rises.
const GUIDE = {
  hero: { gl: 0.03, gw: 0.5 }, story1: { gl: 0.055, gw: 0.4 }, story2: { gl: 0.045, gw: 0.2 },
  story3: { gl: 0.06, gw: 0.12 }, rise: { gl: 0.085, gw: 0.34 },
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
  hero:    { bloom: 1, orbit: 0.3, camR: 7.0, camY: 1.1, tilt: 0.6, sx: 0, sy: -0.17 },  // a touch smaller and higher on phones, so the name has room
  story1:  { bloom: 0.72, orbit: 0.7, camR: 8.2, camY: 1.0, tilt: 0.42, sx: 0, sy: -0.12 },
  story2:  { bloom: 0.38, orbit: 1.0, camR: 8.2, camY: 0.8, tilt: 0.22, sx: 0, sy: -0.12 },
  story3:  { rhythm: 1, bloom: 0, orbit: 1.25, camR: 7.8, camY: 0.7, tilt: 0.08, sx: 0, sy: -0.12 },
  rise:    { bloom: 1, orbit: 1.57, camR: 8.4, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.12 },
};

// Site mode: render loop, smooth scroll, and the scroll story that drives the lily.
export function startSite(lily, { reduce }) {
  const { cam, flower, state } = lily;
  gsap.registerPlugin(ScrollTrigger);
  const P = matchMedia('(min-width: 900px)').matches ? WIDE : NARROW;
  for (const k of Object.keys(MOOD)) for (const p of [WIDE, NARROW]) Object.assign(p[k], MOOD[k], GUIDE[k]);
  // rhythm: chain and flower sway together (03). (The chains' bind has its own timeline, below.)
  for (const p of [WIDE, NARROW]) for (const k of Object.keys(p)) p[k] = { rhythm: 0, ...p[k] };
  Object.assign(state, P.hero, { bind: 0 });
  const chains = createChains(lily, { reduce });
  const seed = createSeed(lily);
  // seed scene: the flower dissolves into light as the seed appears (dust, seed), then it brightens (grow)
  const G = P === WIDE ? REGROWN.wide : REGROWN.narrow;
  // pose…spin: the seed growing back into the flower: its new pose, the seed leaving, the bud's size,
  // its petals opening, its turning, and the garden round it
  const morph = { size: 1, seed: 0, grow: 0, dust: 0, light: 0, centre: 0, sink: 0,
    pose: 0, leave: 0, size2: 0, open: 0, spin: 0, garden: 0 };
  // before it breaks into light, the risen flower sinks (screen fraction, down)
  const SINK = P === WIDE ? 0.16 : 0.12;
  const SEED_MOOD = 52; // how bright the seed scene's background glow is (the look's light colour × this, out of 255)
  const dust = createDust(flower);
  const garden = createGarden(lily, { narrow: P === NARROW }), gardenWords = document.querySelector('.lt-big');
  const light = createLight(lily), IN = P === WIDE ? ENTER.wide : ENTER.narrow;
  // the story's flower sits above the middle now (rise.sy); the seed keeps the place it was tuned for
  const SEED_Y = 0.05 - P.rise.sy;
  // enter: moving into the flower; wall: the light over Digital Art, fading as it scrolls on; lift: the veil thinning again
  const pass = { enter: 0, wall: 1, lift: 0 };
  // computers: Digital Art overlaps the story's last screen, so the wall comes up out of the flower in place
  const joined = P === WIDE && !reduce;
  document.querySelector('#art').classList.toggle('join', joined);
  // The finale (Contact): the story comes full circle. The points of light gather back into the flower, which
  // opens from a bud in its hero pose, free of the chains, behind the invitation. 0 = not yet, 1 = in full bloom.
  const finale = { v: 0 };
  const FIN = { ...P.hero, ...MOOD.hero, ...GUIDE.hero, sy: P === WIDE ? -0.15 : -0.17 };
  const FIN_KEYS = Object.keys(FIN);
  const clamp01 = (x) => Math.min(1, Math.max(0, x)), smooth = (x) => x * x * (3 - 2 * x);
  const canvas = lily.renderer.domElement; let soft = 0; // soft: how far out of focus the scene is (px)
  let pastArt = false; // from Digital Art onward the story's flower, chains and seed are put away

  lily.ready
    .then(() => document.body.classList.add('ready'))
    .catch((e) => { console.error('lily load failed', e); document.body.classList.add('ready'); });

  // Pointer: the flower turns a little toward the cursor (eased, so it feels like it has weight), and the cursor
  // pushes the chains. On touch screens a finger does the same while it's down.
  const pointer = { x: 0, y: 0, tx: 0, ty: 0, on: false, last: 0 };
  addEventListener('pointermove', (e) => {
    pointer.tx = (e.clientX / innerWidth) * 2 - 1; pointer.ty = -((e.clientY / innerHeight) * 2 - 1);
    pointer.on = true; pointer.last = performance.now();
  }, { passive: true });
  addEventListener('pointerleave', () => { pointer.on = false; });
  addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') pointer.on = false; });
  const clock = new THREE.Clock(), turnQ = new THREE.Quaternion();
  (function frame() {
    const t = clock.getElapsedTime();
    // the finale borrows the flower for a moment: blend the pose toward it, render, then hand the story's pose back
    pastArt = pass.enter > 0.995; // behind the closed veil the flower is put away (it comes back if you scroll up again)
    const fin = finale.v, regrown = morph.pose > 0.001, saved = fin > 0.001 || regrown ? {} : null;
    if (regrown) {
      for (const key of ['orbit', 'camR', 'camY']) { saved[key] = state[key]; state[key] += (G[key] - state[key]) * morph.pose; }
      saved.bloom = state.bloom; state.bloom = morph.open;
      if (!reduce) for (const key of ['camR', 'camY']) state[key] += (IN[key] - state[key]) * smooth(pass.enter);
    } else if (saved) {
      const k = smooth(clamp01(fin * 1.6));                       // the pose arrives first...
      for (const key of FIN_KEYS) { saved[key] = state[key]; state[key] += (FIN[key] - state[key]) * k; }
      saved.bloom = state.bloom; state.bloom = smooth(clamp01((fin - 0.4) / 0.6)); // ...then it opens from a bud
    }
    const gather = smooth(clamp01(fin / 0.45));                   // the light flows back into the flower
    const enter = pass.enter * (1 - smooth(clamp01(fin * 1.6))), away = smooth(clamp01(enter * 1.5)); // away: what fades as you move in
    flower.visible = !pastArt || fin > 0.001;
    const broken = morph.size2 > 0 ? 0 : morph.dust * (1 - gather); // how far the flower has broken into light
    lily.dissolve(smooth(clamp01(broken / 0.6)));
    lily.update?.(t);
    // tilt the face up (scroll-driven); in 03 it rocks gently, in step with its chains
    if (!reduce) { pointer.x += (pointer.tx - pointer.x) * 0.06; pointer.y += (pointer.ty - pointer.y) * 0.06; }
    // tilt the face up (scroll-driven); in 03 it rocks with its chains; and it leans a little toward the cursor
    flower.rotation.set(-state.tilt - pointer.y * 0.12, pointer.x * 0.28, reduce ? 0 : chainSway(t, state.rhythm));
    flower.position.set(0, 0, 0); flower.scale.setScalar(1);
    if (morph.size2 > 0) { // grown from the seed: upright, turning round its stem
      const R = REGROWN, s = 0.02 + 0.98 * morph.size2;
      flower.quaternion.setFromUnitVectors(R.up, R.stand)
        .premultiply(turnQ.setFromAxisAngle(R.stand, morph.spin * Math.PI * 2 + pointer.x * 0.28));
      flower.scale.setScalar(s);
      flower.position.copy(R.foot).applyQuaternion(flower.quaternion).addScaledVector(R.stand, R.height).multiplyScalar(-s);
    }
    cam.position.set(Math.sin(state.orbit) * state.camR, state.camY, Math.cos(state.orbit) * state.camR);
    cam.lookAt(state.lookX, state.lookY, 0);
    // the background petals fade away as the flower turns to dust: the seed part has none
    lily.updatePetals?.(t, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), Math.min(1, scrollY / innerHeight), 1 - morph.dust * (1 - gather)); // (nor the flower that grows from it)
    // shift the picture so the flower lands at (sx, sy) on screen without changing the camera angle
    const w = innerWidth, h = innerHeight, sink = morph.sink * SINK;
    let fy = state.sy + sink + (G.sy - morph.size2 * G.rise - state.sy - sink) * morph.pose; // the flower's height on screen
    if (!reduce) fy += (IN.y - fy) * smooth(enter);
    cam.setViewOffset(w, h, -state.sx * w, -fy * h, w, h);
    // glow sits behind the flower and fades away with it on the way to the gallery
    // in the seed scene the background glow takes the look's light colour (dark), so the light and the page are one
    // colour, after Noomo's feather; it changes with Reimagine. It blends in as the seed appears.
    const lc = lily.lightColor.value, k = morph.seed;
    const mood = [state.gr + (lc.r * SEED_MOOD - state.gr) * k, state.gg + (lc.g * SEED_MOOD - state.gg) * k, state.gb + (lc.b * SEED_MOOD - state.gb) * k];
    lily.setMood(mood[0], mood[1], mood[2], 0.5 + state.sx, 0.5 + fy, 1 - away);
    // the guiding light: each chapter's own, closing in on the points as they gather; the seed's shaft takes over from
    // it, and hands it back, wide, as the flower opens again. Over the wall it rests, then fades as you scroll on.
    const onSeed = morph.light * morph.seed * (1 - morph.leave), over = smooth(enter);
    const gl = (state.gl + (0.075 - state.gl) * morph.open) * (1 - onSeed), gw = state.gw + (0.11 - state.gw) * morph.dust * (1 - morph.open) + (0.36 - state.gw) * morph.open;
    light(t, { amount: gl + (0.05 * pass.wall - gl) * over, width: (gw + (0.55 - gw) * over) * (P === WIDE ? 1 : 0.7), length: 0.8 - 0.5 * morph.dust * (1 - morph.open), mood, // (over the seed it stops short of its foot)
      veil: smooth(clamp01((enter - (joined ? 0.46 : 0.38)) / (joined ? 0.44 : 0.6))) * (1 - pass.lift), heart: 0.07 * Math.sin(Math.PI * clamp01((enter - 0.3) / 0.7)) });
    chains(t, { show: !pastArt ? 1 - away : 0, bind: state.bind, rhythm: state.rhythm,
      pointer: pointer.on ? { x: pointer.tx, y: pointer.ty } : null });
    // the seed swells out of the sunken flower's spot and floats up to its place
    seed(t, { x: state.sx, y: state.sy + SEED_Y + sink * (1 - morph.seed) ** 1.5 + morph.centre * G.centre,
      show: !pastArt ? morph.seed : 0, grow: morph.grow, light: morph.light, leave: morph.leave, mood });
    dust(t, broken, undefined, seed.place); // in the seed scene the flower breaks into points of light (and gathers again at the end)
    garden({ draw: morph.garden, show: pastArt ? 0 : 1 - away, words: gardenWords, near: reduce ? 0 : smooth(enter) });
    // computers: as you come close the flower slips out of focus into its own light, and the pieces come into focus out of
    // it (motionWall.js), so the veil closes over something already soft
    const blur = joined && enter < 0.995 ? Math.round(56 * smooth(clamp01((enter - 0.42) / 0.38))) / 2 : 0;
    if (blur !== soft) { soft = blur; canvas.style.filter = blur ? `blur(${blur}px)` : ''; }
    lily.render();
    if (saved) Object.assign(state, saved);
    requestAnimationFrame(frame);
  })();

  if (!reduce) {
    // a soft, slightly slower page glide (after Noomo's rhythm): it eases to a stop over about a second
    const lenis = new Lenis({ lerp: 0.065, wheelMultiplier: 0.9, touchMultiplier: 1.1 });
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((x) => lenis.raf(x * 1000));
    gsap.ticker.lagSmoothing(0);
    // the page stays put while the artwork viewer is open
    addEventListener('viewer', (e) => (e.detail.open ? lenis.stop() : lenis.start()));
    const jump = createJump({ lenis });
    // the logo goes back to the top the same way
    addEventListener('go-top', (e) => {
      e.preventDefault();
      jump(null);
    });
    // and while the opening plays
    if (document.documentElement.classList.contains('intro-on')) { lenis.stop(); addEventListener('intro:done', () => lenis.start(), { once: true }); }
  }
  // the flower, chains and seed glide after the scroll for about 1.5 s, so the story eases along
  const scrub = reduce ? true : 1.5;
  // don't re-measure the page each time a phone's address bar slides away or back: it makes things jump
  ScrollTrigger.config({ ignoreMobileResize: true });

  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', endTrigger: '#story-rise', end: 'bottom bottom', scrub } })
    // explicit start values, so reloading mid-page or scrolling back up always lands on the right pose
    .fromTo(state, { ...P.hero }, { ...P.story1, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story1 }, { ...P.story2, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story2 }, { ...P.story3, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story3 }, { ...P.rise, duration: 1, immediateRender: false });
  // Seed scene (after Noomo's bird becoming the fur), as one continuous move while the scene scrolls in: the
  // risen bloom dissolves into countless points of light that drift outward and fade, and the seed swells out of
  // that same spot as they thin (the two overlap, so there's never an empty frame) and drops to rest.
  // Then the seed glows on through the closing chapter and the thoughts, and moves on to Digital Art.
  // first, while "They rise" is still on screen, the flower slowly sinks
  gsap.fromTo(morph, { sink: 0 }, { sink: 1, ease: 'power2.inOut', immediateRender: false,
    scrollTrigger: { trigger: '#story-rebirth', start: 'top 85%', end: 'top 40%', scrub } });
  gsap.timeline({ scrollTrigger: { trigger: '#story-rebirth', start: 'top 45%', end: 'center 45%', scrub } })
    .fromTo(morph, { dust: 0 }, { dust: 1, duration: 0.75, ease: 'power1.out', immediateRender: false }, 0.1)
    .fromTo(morph, { seed: 0 }, { seed: 1, duration: 0.5, ease: 'power2.out', immediateRender: false }, 0.5);
  // the seed brightens from the moment it lands through the closing thought
  gsap.fromTo(morph, { grow: 0 }, { grow: 1, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#story-rebirth', start: 'center 45%', endTrigger: '#story-seed', end: 'top -70%', scrub } });
  // as the points gather, light falls from above on the spot where the seed appears, and motes drift up round it; meanwhile the seed comes down to the middle of the screen between them
  gsap.fromTo(morph, { light: 0 }, { light: 1, ease: 'power1.inOut', immediateRender: false,
    scrollTrigger: { trigger: '#story-rebirth', start: 'top -15%', endTrigger: '#story-seed', end: 'top -40%', scrub } });
  // once "How does an idea keep growing?" has come in, light bursts out from behind the seed (once each time you
  // scroll down past that point; scrolling back above the chapter's start makes it ready again)
  if (!reduce) {
    let armed = true;
    ScrollTrigger.create({ trigger: '#story-seed', start: 'top top', end: 'bottom bottom', onUpdate: (self) => {
      if (armed && self.direction > 0 && self.progress > 0.3) { armed = false; seed.burst(); }
      if (self.progress < 0.12) armed = true;
    }, onLeaveBack: () => { armed = true; } });
  }
  gsap.fromTo(morph, { centre: 0 }, { centre: 1, ease: 'power1.inOut', immediateRender: false,
    scrollTrigger: { trigger: '#story-grow', start: 'top 85%', end: 'top 20%', scrub } });
  // each thought: heading and text blur in word by word as it rises, out as it leaves; its hairline draws toward the seed
  gsap.utils.toArray('.pr').forEach((el, i, all) => {
    if (P === NARROW) { // phones: they take turns in one place, each with an equal share of the section's scroll
      const part = (k) => () => `top+=${(el.parentElement.offsetHeight * k) / all.length} bottom`;
      const range = { trigger: el.parentElement, start: part(i), end: part(i + 1) };
      gsap.timeline({ scrollTrigger: { ...range, scrub: true } })
        .fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.5 }).to({}, { duration: 2 }).to(el, { opacity: 0, duration: 0.5 });
      ScrollTrigger.create({ ...range, toggleClass: { targets: el, className: 'drawn' } });
      return;
    }
    for (const part of el.querySelectorAll('h3, p')) scrubLine(part, { reduce, range: { trigger: el, start: 'top 88%', end: 'bottom 8%', hold: 1.6 } });
    ScrollTrigger.create({ trigger: el, start: 'top 75%', end: 'bottom 5%', toggleClass: 'drawn' });
  });
  // the last words. The seed grows back into the flower, after Noomo's
  // feather becoming the phoenix, but quieter: the seed fades as a bud grows inside it, at the same spot, and opens as it
  // rises, for "Welcome to a little world of my own". (Times here match scrubFinale's in reveal.js: 5.7 in all.)
  scrubFinale(document.querySelector('#story-light'), { reduce });
  gsap.fromTo(morph, { pose: 0 }, { pose: 1, ease: 'power1.inOut', immediateRender: false, // the camera takes its place, unseen
    scrollTrigger: { trigger: '#story-light', start: 'top 90%', end: 'top top', scrub } });
  gsap.timeline({ scrollTrigger: { trigger: '#story-light', start: 'top top', end: 'bottom bottom', scrub } })
    .fromTo(morph, { size2: 0 }, { size2: 1, duration: 1.7, ease: 'power2.inOut', immediateRender: false }, 0.3)
    .fromTo(morph, { leave: 0 }, { leave: 1, duration: 0.9, ease: 'power1.inOut', immediateRender: false }, 0.3)
    .fromTo(morph, { open: 0 }, { open: 1, duration: 1.5, ease: 'power1.inOut', immediateRender: false }, 0.75)
    // and then the rest of the garden draws itself round it, line by line
    .fromTo(morph, { garden: 0 }, { garden: 1, duration: 2.7, ease: 'power1.inOut', immediateRender: false }, 1.8)
    .to({}, { duration: 0.01 }, 5.69);
  ScrollTrigger.create({ trigger: '#story-seed', start: 'top bottom', onEnter: garden.load });
  if (!reduce) gsap.fromTo(morph, { spin: 0 }, { spin: REGROWN.turns, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#story-light', start: 'top -60%', endTrigger: '#art', end: joined ? 'top -70%' : 'top 30%', scrub } });
  // the chains: they close round the flower as 02 arrives, and swing back to their corners as 03 arrives
  gsap.timeline({ scrollTrigger: { trigger: '#story-constraint', start: 'top 85%', endTrigger: '#story-end', end: 'center 50%', scrub } })
    .fromTo(state, { bind: 0 }, { bind: 1, duration: 1, ease: 'power1.inOut', immediateRender: false })
    .to(state, { bind: 1, duration: 0.6 })
    .to(state, { bind: 0, duration: 1, ease: 'power1.inOut' });
  // Into Digital Art: as the closing words leave, you move into the flower (ENTER). With the wall joined on, its top
  // is already pinned while this plays, hence the negative positions.
  const at = joined ? { from: 'top 45%', to: 'top -75%' } : { from: 'top 112%', to: 'top 35%' };
  gsap.to(pass, { enter: 1, ease: 'none', scrollTrigger: { trigger: '#art', start: at.from, end: at.to, scrub } });
  gsap.to(pass, { lift: 1, ease: 'none', scrollTrigger: { trigger: '#art', start: joined ? 'top -105%' : 'top 0%', end: '+=45%', scrub: true } });
  gsap.fromTo(pass, { wall: 1 }, { wall: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#side', start: 'top 95%', end: 'top 35%', scrub: true } });
  // the finale: the flower returns as Contact comes up the screen. Off for now (it repeated the hero); set
  // FINALE to true to bring it back. With it off, finale.v stays 0 and the flower stays put away after Digital Art.
  const FINALE = false;
  if (FINALE) gsap.fromTo(finale, { v: 0 }, { v: 1, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#contact', start: 'top 95%', end: 'top 5%', scrub: reduce ? true : 2 } });
  // instead, a photo of a flower field rises slowly behind the invitation (style.css: .contact-field)
  if (!reduce) gsap.fromTo('.contact-field', { yPercent: 12 }, { yPercent: 0, ease: 'none',
    scrollTrigger: { trigger: '#contact', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  // Words blur in one by one (and blur out again on the story lines).
  // the seed's question arrives as the scene scrolls in, holds through the pinned scene, then leaves with it
  // each chapter's text holds still mid-screen while you scroll through it (the first starts as it rises in)
  const phone = matchMedia('(hover: none), (max-width: 700px)').matches;
  gsap.utils.toArray('.story:not(.quiet)').forEach((el, i) => scrubChapter(el, { reduce, start: i ? 'top top' : phone ? 'top 10%' : 'top 45%' }) /* pinned text on phones waits for the hero to leave */);
  gsap.utils.toArray('.head h2, .head p, .about blockquote, .contact .big').forEach((el) => playOnEnter(el, { reduce }));
  document.querySelectorAll('.mw-head h2, .mw-sub').forEach((el) => playOnEnter(el, joined ? { reduce, trigger: '#art', start: 'top -58%', end: 'top -95%' } : { reduce }));
  startMotionWall({ reduce, joined });
  gsap.utils.toArray('.card').forEach((el, i) => gsap.from(el, {
    opacity: 0, y: 40, duration: 0.8, delay: (i % 2) * 0.08, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' },
  }));
  gsap.from('.word span', { yPercent: 30, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out' });
  return { land: (el) => land(el, null) };
}
