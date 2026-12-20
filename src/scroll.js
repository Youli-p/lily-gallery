import * as THREE from 'three';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';

// Site mode: render loop, smooth scroll, and the scroll story that drives the lily.
export function startSite(lily, { reduce, mobile }) {
  const { scene, cam, renderer, flower, state } = lily;
  gsap.registerPlugin(ScrollTrigger);

  lily.ready
    .then(() => document.body.classList.add('ready'))
    .catch((e) => { console.error('lily load failed', e); document.body.classList.add('ready'); });

  let mx = 0, my = 0;
  addEventListener('pointermove', (e) => { mx = e.clientX / innerWidth - 0.5; my = e.clientY / innerHeight - 0.5; });

  const clock = new THREE.Clock();
  (function frame() {
    const t = clock.getElapsedTime();
    lily.update?.(t);
    flower.rotation.y = reduce ? 0 : t * 0.06;
    cam.position.set(Math.sin(state.orbit) * state.camR + mx * 0.5, state.camY - my * 0.4, Math.cos(state.orbit) * state.camR);
    cam.lookAt(state.lookX, state.lookY, 0);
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

  gsap.to(state, { bloom: 0.18, duration: 2.2, ease: 'power2.out' }); // first stir on load
  gsap.timeline({ scrollTrigger: { trigger: '.hero', start: 'top top', endTrigger: '#story-end', end: 'bottom bottom', scrub } })
    .to(state, { bloom: 0.55, orbit: 0.4, camR: 8, duration: 1 })
    .to(state, { bloom: 1, orbit: 0.9, camY: 2.6, camR: 7, lookY: 0.9, duration: 1 })
    .to(state, { orbit: 1.4, camR: 5, camY: 3.2, lookY: 1.2, duration: 1 });
  gsap.to(state, {
    bloom: 0.05, orbit: 2.2, camR: 11, camY: 1.6, lookY: 0.4, lookX: mobile ? 0 : -2.4, ease: 'none',
    scrollTrigger: { trigger: '#art', start: 'top bottom', end: 'top top', scrub },
  });

  gsap.utils.toArray('.line').forEach((el) => gsap.to(el, {
    opacity: 1, y: 0, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 75%', end: 'top 40%', scrub: true },
  }));
  gsap.utils.toArray('.card').forEach((el, i) => gsap.from(el, {
    opacity: 0, y: 40, duration: 0.8, delay: (i % 3) * 0.08, ease: 'power2.out', scrollTrigger: { trigger: el, start: 'top 90%' },
  }));
  gsap.from('.word span', { yPercent: 30, opacity: 0, stagger: 0.12, duration: 1.2, ease: 'power3.out' });
}
