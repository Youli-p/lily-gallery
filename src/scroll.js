import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { scrubChapter, playOnEnter, scrubFinale } from './reveal.js';
import { createChains, chainSway } from './chains.js';
import { createSeed } from './seed.js';
import { createDust } from './dust.js';
import { createGarden } from './garden.js';
import { createDawn } from './dawn.js';
import { createLight } from './light.js';
import { startMotionWall } from './motionWall.js';
import { createJump, land } from './jump.js';
import { createRests } from './rest.js';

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
  rise:    { bloom: 1, orbit: 1.57, camR: 6.3, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.2 },  // higher and a little smaller, so its pale petals stay clear of the words (TURN tips it toward you)
};
// Where the seed lands, and the garden's light then sits (screen fraction from the bottom); lift: how far that light rises
// toward the middle as you move into it, on the way to Digital Art (a soft veil closes over it, and the wall opens there).
const GROUND = { wide: { y: 0.24, lift: 0.18 }, narrow: { y: 0.2, lift: 0.16 } };
// The risen flower (fourth line) tips its face toward you, so its heart shows, and turns slowly round its own stem by
// itself: the one thing in the story that moves without scrolling.
const TURN = {
  seconds: 40, tip: 1.05,  // a full turn; how far it tips (radians)
  foot: new THREE.Vector3(0.05, 0, 0.12), stem: new THREE.Vector3(-0.34, 0.42, 0.84).normalize(), // a point on its stem and the way up it, in its own space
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
  rise:    { bloom: 1, orbit: 1.57, camR: 8.8, camY: 1.4, tilt: 0.9, sx: 0, sy: -0.18 },
};

// Site mode: render loop, smooth scroll, and the scroll story that drives the lily.
export function startSite(lily, { reduce }) {
  const { cam, flower, state } = lily;
  gsap.registerPlugin(ScrollTrigger);
  const P = matchMedia('(min-width: 900px)').matches ? WIDE : NARROW;
  for (const k of Object.keys(MOOD)) for (const p of [WIDE, NARROW]) Object.assign(p[k], MOOD[k], GUIDE[k]);
  // rhythm: chain and flower sway together (03). (The chains' bind has its own timeline, below.)
  for (const p of [WIDE, NARROW]) for (const k of Object.keys(p)) p[k] = { rhythm: 0, turn: k === 'rise' ? 1 : 0, ...p[k] };
  Object.assign(state, P.hero, { bind: 0 });
  const chains = createChains(lily, { reduce });
  const seed = createSeed(lily);
  // seed scene: the flower dissolves into light as the seed appears (dust, seed), then it brightens (grow)
  const LAND = P === WIDE ? GROUND.wide : GROUND.narrow;
  // charge…garden: the seed fills with light, falls, is gone into the ground; the flash, the dawn that stays, and the
  // wave of light that draws the garden (dawn.js, garden.js)
  const morph = { seed: 0, grow: 0, dust: 0, light: 0, sink: 0,
    charge: 0, fall: 0, leave: 0, flash: 0, dawn: 0, garden: 0 };
  // before it breaks into light, the risen flower sinks (screen fraction, down)
  const SINK = P === WIDE ? 0.16 : 0.12;
  const SEED_MOOD = 52; // how bright the seed scene's background glow is (the look's light colour × this, out of 255)
  const dust = createDust(flower);
  const garden = createGarden(lily, { narrow: P === NARROW }), gardenWords = document.querySelector('.lt-big');
  const light = createLight(lily), dawn = createDawn(lily, { narrow: P === NARROW });
  // the story's flower sits above the middle now (rise.sy); the seed keeps the place it was tuned for
  const SEED_Y = 0.05 - P.rise.sy;
  // enter: moving into the garden's light; wall: the light over Digital Art, fading as it scrolls on; lift: the veil thinning again
  const pass = { enter: 0, wall: 1, lift: 0 };
  // computers: Digital Art overlaps the story's last screen, so the wall comes up out of the light in place
  const joined = P === WIDE && !reduce;
  document.querySelector('#art').classList.toggle('join', joined);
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
  const turnQ = new THREE.Quaternion(), tipQ = new THREE.Quaternion(), footV = new THREE.Vector3(), Z = new THREE.Vector3(0, 0, 1);
  let turned = 0, lastT = 0; // how far the risen flower has turned (radians)
  const clock = new THREE.Clock(), from = { x: 0.5, y: LAND.y }, ground = { x: 0.5, y: LAND.y }, seedAt = { x: 0.5, y: 0.7 };
  (function frame() {
    const t = clock.getElapsedTime();
    pastArt = pass.enter > 0.995; // behind the closed veil the flower is put away (it comes back if you scroll up again)
    const enter = pass.enter, away = smooth(clamp01(enter * 1.5)); // away: what fades as you move in
    flower.visible = !pastArt && morph.charge < 0.001; // (once the seed fills with light the flower is long gone)
    lily.dissolve(smooth(clamp01(morph.dust / 0.6)));
    lily.update?.(t);
    // tilt the face up (scroll-driven); in 03 it rocks gently, in step with its chains
    if (!reduce) { pointer.x += (pointer.tx - pointer.x) * 0.06; pointer.y += (pointer.ty - pointer.y) * 0.06; }
    // tilt the face up (scroll-driven); in 03 it rocks with its chains; and it leans a little toward the cursor
    flower.rotation.set(-state.tilt - pointer.y * 0.12, pointer.x * 0.28, reduce ? 0 : chainSway(t, state.rhythm));
    flower.position.set(0, 0, 0); flower.scale.setScalar(1);
    const dt = Math.min(0.1, t - lastT); lastT = t;
    if (state.turn > 0.001) {
      if (!reduce && flower.visible) turned += dt * Math.PI * 2 / TURN.seconds * state.turn;
      if (state.turn > 0.999 && turned > Math.PI) turned -= Math.PI * 2; // (the same place; so leaving never unwinds more than half a turn)
      turnQ.setFromAxisAngle(TURN.stem, turned * state.turn);
      flower.quaternion.premultiply(tipQ.setFromAxisAngle(Z, -TURN.tip * state.turn));
      flower.position.copy(TURN.foot).sub(footV.copy(TURN.foot).applyQuaternion(turnQ)).applyQuaternion(flower.quaternion); // round its stem
      flower.quaternion.multiply(turnQ);
    } else turned = 0;
    cam.position.set(Math.sin(state.orbit) * state.camR, state.camY, Math.cos(state.orbit) * state.camR);
    cam.lookAt(state.lookX, state.lookY, 0);
    // the background petals fade away as the flower turns to dust: the seed part has none
    lily.updatePetals?.(t, scrollY / Math.max(1, document.documentElement.scrollHeight - innerHeight), Math.min(1, scrollY / innerHeight), 1 - morph.dust);
    // shift the picture so the flower lands at (sx, sy) on screen without changing the camera angle
    const w = innerWidth, h = innerHeight, sink = morph.sink * SINK;
    const fy = state.sy + sink; // the flower's height on screen
    cam.setViewOffset(w, h, -state.sx * w, -fy * h, w, h);
    // glow sits behind the flower and fades away with it on the way to the gallery
    // in the seed scene the background glow takes the look's light colour (dark), so the light and the page are one
    // colour, after Noomo's feather; it changes with Reimagine. It blends in as the seed appears.
    const lc = lily.lightColor.value, k = morph.seed;
    const mood = [state.gr + (lc.r * SEED_MOOD - state.gr) * k, state.gg + (lc.g * SEED_MOOD - state.gg) * k, state.gb + (lc.b * SEED_MOOD - state.gb) * k];
    lily.setMood(mood[0], mood[1], mood[2], 0.5 + state.sx, 0.5 + fy + (0.42 - LAND.y - fy) * morph.dawn, 1 - away); // it comes down to the garden with the light
    // the guiding light: each chapter's own, closing in on the points as they gather; the seed's shaft takes over from
    // it, and hands it back, wide, over the garden. Over the wall it rests, then fades as you scroll on.
    const onSeed = morph.light * morph.seed * (1 - morph.leave), over = smooth(enter);
    const wide = Math.max(morph.fall, morph.dawn); // it opens out as the seed falls, so no column is left above the landing
    const gl = (state.gl + (0.05 - state.gl) * morph.dawn) * (1 - onSeed), gw = state.gw + (0.11 - state.gw) * morph.dust * (1 - wide) + (0.42 - state.gw) * wide;
    light(t, { amount: gl + (0.05 * pass.wall - gl) * over, width: (gw + (0.55 - gw) * over) * (P === WIDE ? 1 : 0.7), length: 0.8 - 0.5 * morph.dust * (1 - wide), mood, // (over the seed it stops short of its foot)
      veil: smooth(clamp01((enter - (joined ? 0.46 : 0.38)) / (joined ? 0.44 : 0.6))) * (1 - pass.lift), heart: 0.14 * Math.sin(Math.PI * clamp01((enter - 0.3) / 0.7)) });
    chains(t, { show: !pastArt ? 1 - away : 0, bind: state.bind, rhythm: state.rhythm,
      pointer: pointer.on ? { x: pointer.tx, y: pointer.ty } : null });
    // the seed swells out of the sunken flower's spot and floats up to its place
    seed(t, { x: state.sx, y: state.sy + SEED_Y + sink * (1 - morph.seed) ** 1.5,
      show: !pastArt ? morph.seed : 0, grow: morph.grow, light: morph.light, charge: morph.charge, fall: morph.fall, to: 0.5 - LAND.y, leave: morph.leave, mood });
    dust(t, morph.dust, seed.place); // in the seed scene the flower breaks into points of light
    // where the light is: it lands on the ground, and rises to the middle of the screen as you move into it
    const near = reduce ? 0 : smooth(enter);
    ground.y = LAND.y + LAND.lift * near; seedAt.x = 0.5 + state.sx; seedAt.y = seed.at;
    garden({ draw: morph.garden, show: pastArt ? 0 : 1 - smooth(clamp01(enter * 1.2)), words: gardenWords, near, ground, from });
    dawn(t, { seed: seedAt, from: seed.rest, ground, core: morph.charge * (1 - morph.leave), trail: Math.min(1, morph.fall * 3) * (1 - morph.leave),
      flash: morph.flash * (reduce ? 0.3 : 1), wave: morph.garden, glow: morph.dawn * (1 + 1.2 * near), show: pastArt ? 0 : 1 - smooth(clamp01((enter - 0.6) / 0.4)) });
    // computers: as you come close the garden slips out of focus into its own light, and the pieces come into focus out of
    // it (motionWall.js), so the veil closes over something already soft
    const blur = joined && enter < 0.995 ? Math.round(56 * smooth(clamp01((enter - 0.42) / 0.38))) / 2 : 0;
    if (blur !== soft) { soft = blur; canvas.style.filter = blur ? `blur(${blur}px)` : ''; }
    lily.render();
    requestAnimationFrame(frame);
  })();

  // the story's resting places (rest.js), in page px: filled in below, once the chapters are set up
  let stages = () => [[0, Infinity]];
  if (!reduce) {
    // a soft, slightly slower page glide (after Noomo's rhythm): it eases to a stop over about a second
    const rests = createRests(() => stages());
    const lenis = new Lenis({ lerp: 0.065, wheelMultiplier: 0.9, touchMultiplier: 1.1, virtualScroll: rests });
    rests.start(lenis);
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

  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', endTrigger: '#story-rise', end: 'top -165%', scrub } })
    // explicit start values, so reloading mid-page or scrolling back up always lands on the right pose
    .fromTo(state, { ...P.hero }, { ...P.story1, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story1 }, { ...P.story2, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story2 }, { ...P.story3, duration: 1, immediateRender: false })
    .fromTo(state, { ...P.story3 }, { ...P.rise, duration: 1, immediateRender: false });
  // Seed scene (after Noomo's bird becoming the fur), as one continuous move while the scene scrolls in: the
  // risen bloom dissolves into countless points of light that drift outward and fade, and the seed swells out of
  // that same spot as they thin (the two overlap, so there's never an empty frame) and drops to rest.
  // It all happens under the fourth line; positions are screens scrolled into its chapter (340% in all, style.css).
  // first the flower slowly sinks
  gsap.fromTo(morph, { sink: 0 }, { sink: 1, ease: 'power2.inOut', immediateRender: false,
    scrollTrigger: { trigger: '#story-rise', start: 'top -115%', end: 'top -160%', scrub } });
  gsap.timeline({ scrollTrigger: { trigger: '#story-rise', start: 'top -150%', end: 'top -265%', scrub } })
    .fromTo(morph, { dust: 0 }, { dust: 1, duration: 0.75, ease: 'power1.out', immediateRender: false }, 0.1)
    .fromTo(morph, { seed: 0 }, { seed: 1, duration: 0.5, ease: 'power2.out', immediateRender: false }, 0.5);
  // the seed brightens from the moment it lands until the words leave
  gsap.fromTo(morph, { grow: 0 }, { grow: 1, ease: 'none', immediateRender: false,
    scrollTrigger: { trigger: '#story-rise', start: 'top -260%', end: 'top -335%', scrub } });
  // as the points gather, light falls from above on the spot where the seed appears, and motes drift up round it
  gsap.fromTo(morph, { light: 0 }, { light: 1, ease: 'power1.inOut', immediateRender: false,
    scrollTrigger: { trigger: '#story-rise', start: 'top -195%', end: 'top -295%', scrub } });
  // once the seed has landed, light bursts out from behind it (once each time you scroll down past that point;
  // scrolling back above it makes it ready again)
  if (!reduce) {
    let armed = true;
    ScrollTrigger.create({ trigger: '#story-rise', start: 'top -230%', end: 'bottom bottom', onUpdate: (self) => {
      if (armed && self.direction > 0 && self.progress > 0.35) { armed = false; seed.burst(); }
    }, onLeaveBack: () => { armed = true; } });
  }
  // the last words. The seed fills with light and falls; where it lands the light opens over the ground and the garden
  // draws itself in its wake, for "Welcome to a little world of my own". (Times match scrubFinale's in reveal.js: 5.7 in all.)
  scrubFinale(document.querySelector('#story-light'), { reduce });
  gsap.timeline({ scrollTrigger: { trigger: '#story-light', start: 'top top', end: 'bottom bottom', scrub } })
    .fromTo(morph, { charge: 0 }, { charge: 1, duration: 1, ease: 'power1.inOut', immediateRender: false }, 0)
    .fromTo(morph, { fall: 0 }, { fall: 1, duration: 1.1, ease: 'power2.in', immediateRender: false }, 0.7)
    .fromTo(morph, { leave: 0 }, { leave: 1, duration: 0.25, ease: 'none', immediateRender: false }, 1.7)
    .fromTo(morph, { flash: 0 }, { flash: 1, duration: 0.3, ease: 'power2.out', immediateRender: false }, 1.7)
    .to(morph, { flash: 0, duration: 1.6, ease: 'power1.inOut' }, 2.05)
    .fromTo(morph, { dawn: 0 }, { dawn: 1, duration: 1.4, ease: 'power1.inOut', immediateRender: false }, 1.8)
    .fromTo(morph, { garden: 0 }, { garden: 1, duration: 2.6, ease: 'sine.out', immediateRender: false }, 1.75)
    .to({}, { duration: 0.01 }, 5.69);
  ScrollTrigger.create({ trigger: '#story-rise', start: 'top top', onEnter: garden.load });
  // the chains: they close round the flower as 02 arrives, and swing back to their corners as 03 arrives
  gsap.timeline({ scrollTrigger: { trigger: '#story-constraint', start: 'top 85%', endTrigger: '#story-end', end: 'center 50%', scrub } })
    .fromTo(state, { bind: 0 }, { bind: 1, duration: 1, ease: 'power1.inOut', immediateRender: false })
    .to(state, { bind: 1, duration: 0.6 })
    .to(state, { bind: 0, duration: 1, ease: 'power1.inOut' });
  // Into Digital Art: as the closing words leave, you move into the garden's light. With the wall joined on, its top
  // is already pinned while this plays, hence the negative positions.
  const at = joined ? { from: 'top 45%', to: 'top -75%' } : { from: 'top 112%', to: 'top 35%' };
  gsap.to(pass, { enter: 1, ease: 'none', scrollTrigger: { trigger: '#art', start: at.from, end: at.to, scrub } });
  gsap.to(pass, { lift: 1, ease: 'none', scrollTrigger: { trigger: '#art', start: joined ? 'top -105%' : 'top 0%', end: '+=45%', scrub: true } });
  gsap.fromTo(pass, { wall: 1 }, { wall: 0, ease: 'none', immediateRender: false, scrollTrigger: { trigger: '#side', start: 'top 95%', end: 'top 35%', scrub: true } });
  // the lily field rises slowly behind the invitation at the end (style.css: .contact-field)
  if (!reduce) gsap.fromTo('.contact-field', { yPercent: 12 }, { yPercent: 0, ease: 'none',
    scrollTrigger: { trigger: '#contact', start: 'top bottom', end: 'bottom bottom', scrub: true } });

  // Words blur in one by one (and blur out again on the story lines).
  // each chapter's text holds still mid-screen while you scroll through it (the first starts as it rises in)
  const phone = matchMedia('(hover: none), (max-width: 700px)').matches;
  const chapters = gsap.utils.toArray('.story').map((el, i) => scrubChapter(el, { reduce, hold: el.id !== 'story-rise' ? 0 : phone ? 3.8 : 2.1, start: i ? 'top top' : phone ? 'top 10%' : 'top 45%' }) /* pinned text on phones waits for the hero to leave */);
  const topOf = (id) => { const el = document.querySelector(id); return el.getBoundingClientRect().top + scrollY; };
  if (!reduce) stages = () => {
    const h = innerHeight, held = chapters.map((c) => c()), [from, to] = held.pop(), rise = topOf('#story-rise'), last = topOf('#story-light');
    const span = (document.querySelector('#story-light').offsetHeight - h) / 5.7; // (its timeline is 5.7 long)
    return [[0, h * 0.04], ...held,
      [Math.max(from, rise + h * 1.15), rise + h * 1.35], [rise + h * 2.75, Math.max(to, rise + h * 2.8)], // the fourth line: the open flower, then the seed
      [last + span * 3.7, last + span * 5],                                 // the garden, its words in
      [topOf('#art') + h * (joined ? 1.12 : -0.3), Infinity]];              // Digital Art, its pieces in place
  };
  gsap.utils.toArray('.head h2, .head p, .about blockquote, .contact .big').forEach((el) => playOnEnter(el, { reduce }));
  document.querySelectorAll('.mw-head h2, .mw-sub').forEach((el) => playOnEnter(el, joined ? { reduce, trigger: '#art', start: 'top -58%', end: 'top -95%' } : { reduce }));
  startMotionWall({ reduce, joined });
  gsap.utils.toArray('.card').forEach((el, i) => gsap.from(el, {
    opacity: 0, y: 40, duration: 0.8, delay: (i % 2) * 0.08, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' },
  }));
  gsap.from('.word span', { yPercent: 30, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out' });
  return { land: (el) => land(el, null) };
}
