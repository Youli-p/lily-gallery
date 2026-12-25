// The opening, after qart.gallery: on a dark, grainy screen a thin line draws the logo (the V, then the stem and
// its bowl, then the leaf, like a sprout), it fills in cream and the leaf gives one small sway, while two
// captions pass beneath it: "Day ends. / Something opens." A hairline under them fills as the flower loads, so
// the opening is also the loading screen. Then the mark glides into its place in the menu bar and the dark lifts
// away like a curtain, uncovering the hero.
//   Once a visit it plays in full (~5 s, so the captions can be read); after that (a reload, the logo) a short version: the mark, then the glide.
//   A click, key, scroll or touch skips ahead. With reduce motion: the mark, then a plain fade.
import gsap from 'gsap';

const T = { draw: [0.15, 1.9], fill: 1.75, words: [0.5, 2.1], hold: 4.4, glide: 1.05, lift: 1.1 };

export function startIntro(lily, { reduce, skip }) {
  const root = document.documentElement, el = document.getElementById('intro');
  if (!el) return;
  const done = () => {
    root.classList.remove('intro-on', 'intro-hold');
    el.remove();
    try { sessionStorage.setItem('yp-intro', '1'); } catch (e) {}
    dispatchEvent(new Event('intro:done'));
  };
  if (skip) return done();
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  scrollTo(0, 0);

  // the stylesheet is in now: show the stage, and let the curtain (not the cover from index.html) hide the page
  el.querySelector('.intro-stage').style.visibility = 'visible';
  el.style.background = 'transparent';

  const short = root.classList.contains('intro-short');
  const mark = el.querySelector('.intro-mark'), curtain = el.querySelector('.intro-curtain');
  const [pv, pstem, pleaf] = mark.querySelectorAll('path');
  const words = el.querySelectorAll('.intro-words span'), bar = el.querySelector('.intro-load i');

  // the hairline: creeps toward 90% while loading, then fills
  let loaded = false;
  const load = { p: 0 };
  const creep = gsap.to(load, { p: 0.9, duration: 6, ease: 'power2.out', onUpdate: () => gsap.set(bar, { scaleX: load.p }) });
  const ready = Promise.race([lily.ready.catch(() => {}), new Promise((r) => setTimeout(r, 12000))]).then(() => {
    loaded = true; creep.kill();
    return new Promise((r) => gsap.to(load, { p: 1, duration: 0.35, ease: 'power1.out', onUpdate: () => gsap.set(bar, { scaleX: load.p }), onComplete: r }));
  });

  // the drawing, filling and captions
  const tl = gsap.timeline({ paused: true });
  if (!short && !reduce) {
    const [a, b] = T.draw;
    tl.to(pv, { strokeDashoffset: 0, duration: 0.85, ease: 'power2.inOut' }, a)
      .to(pstem, { strokeDashoffset: 0, duration: 1.15, ease: 'power2.inOut' }, a + 0.3)
      .fromTo(pleaf, { strokeDashoffset: 1, rotate: -14 }, { strokeDashoffset: 0, rotate: 0, duration: 0.75, ease: 'power2.out' }, b - 0.75)
      .to([pv, pstem, pleaf], { fillOpacity: 1, strokeOpacity: 0, duration: 0.7, ease: 'power1.inOut', stagger: 0.08 }, T.fill)
      .fromTo(pleaf, { rotate: 0 }, { keyframes: [{ rotate: 7, duration: 0.35, ease: 'sine.out' }, { rotate: 0, duration: 0.9, ease: 'elastic.out(1, 0.45)' }] }, T.fill + 0.15);
    const HID = { opacity: 0, filter: 'blur(8px)', y: 6 }, SHOW = { opacity: 1, filter: 'blur(0px)', y: 0 };
    T.words.forEach((at, i) => {
      tl.fromTo(words[i], HID, { ...SHOW, duration: 0.45, ease: 'power2.out' }, at);
      if (i < words.length - 1) tl.to(words[i], { ...HID, y: -6, duration: 0.35, ease: 'power2.in' }, T.words[i + 1] - 0.3);
    });
    tl.to({}, { duration: 0 }, T.hold);
  } else {
    gsap.set(mark, { opacity: 0, scale: 0.94 });
    tl.to(mark, { opacity: 1, scale: 1, duration: 0.5, ease: 'power2.out' }, 0.05).to({}, { duration: 0 }, 0.6);
  }
  const pace = matchMedia('(hover: none), (max-width: 700px)').matches ? 1.15 : 1; // phones: a little quicker, still time to read
  tl.timeScale(pace).play();
  const played = new Promise((r) => tl.eventCallback('onComplete', r));

  // a click, key, scroll or touch skips ahead (once the flower is there, straight to the hand-off)
  let skipped = false;
  const skipAhead = () => {
    if (skipped) return; skipped = true;
    tl.progress(1);
    gsap.set(words, { opacity: 0 }); gsap.set(words[words.length - 1], { opacity: 1, filter: 'blur(0px)', y: 0 });
  };
  const opts = { passive: true };
  for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) addEventListener(ev, skipAhead, opts);
  const unlisten = () => { for (const ev of ['pointerdown', 'keydown', 'wheel', 'touchstart']) removeEventListener(ev, skipAhead, opts); };

  Promise.all([played, ready]).then(() => {
    unlisten();
    el.classList.add('handoff');
    root.classList.add('intro-hold');  // the menu bar's own logo stays hidden until the mark lands on it
    root.classList.remove('intro-on'); // the hero starts to arrive as the curtain lifts
    if (reduce) {
      gsap.to(el, { opacity: 0, duration: 0.6, ease: 'power1.out', onComplete: done });
      return;
    }
    // glide the mark onto the menu bar's logo (same shape, so it lands exactly)
    const target = document.querySelector('nav .mark img');
    const from = mark.getBoundingClientRect(), to = target ? target.getBoundingClientRect() : null;
    const out = gsap.timeline({ onComplete: done });
    out.timeScale(pace > 1 ? 1.3 : 1);
    out.to(el.querySelectorAll('.intro-words, .intro-load'), { opacity: 0, duration: 0.3, ease: 'power1.in' }, 0);
    if (to && to.width) {
      const s = to.height / from.height;
      out.to(mark, { x: to.left + to.width / 2 - (from.left + from.width / 2), y: to.top + to.height / 2 - (from.top + from.height / 2),
        scale: s, duration: T.glide, ease: 'power3.inOut', transformOrigin: '50% 50%' }, 0.1);
    } else out.to(mark, { opacity: 0, duration: 0.5 }, 0.1);
    out.fromTo(curtain, { clipPath: 'inset(0% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 100% 0%)', duration: T.lift, ease: 'power3.inOut' }, 0.25);
  });
}
