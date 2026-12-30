// Blur-in word reveal: text arrives word by word, sliding in from a soft motion blur and sharpening.
import { gsap } from 'gsap';

// Wrap each word of `el` in <span class="w">, keeping inline elements such as <i> (so italic accents survive).
export function splitWords(el) {
  if (el.dataset.split) return el.querySelectorAll('.w');
  const walk = (node) => {
    for (const child of [...node.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const parts = child.textContent.split(/(\s+)/);
        const frag = document.createDocumentFragment();
        for (const part of parts) {
          if (!part) continue;
          if (/^\s+$/.test(part)) { frag.append(part); continue; }
          const w = document.createElement('span');
          w.className = 'w';
          w.textContent = part;
          frag.append(w);
        }
        child.replaceWith(frag);
      } else if (child.nodeType === Node.ELEMENT_NODE) {
        walk(child);
      }
    }
  };
  walk(el);
  el.dataset.split = '1';
  return el.querySelectorAll('.w');
}

// On phones text only fades, in place, and the scrolling story fades whole blocks rather than single words: phone
// browsers redraw many small moving or changing pieces unsteadily while you scroll (the text shivers).
const CALM = matchMedia('(hover: none), (max-width: 700px)').matches;
const HIDDEN = CALM ? { opacity: 0 } : { opacity: 0, x: 48, filter: 'blur(14px)' };
const SHOWN = CALM ? { opacity: 1 } : { opacity: 1, x: 0, filter: 'blur(0px)' };
const gone = (x, blur) => (CALM ? { opacity: 0 } : { opacity: 0, x, filter: `blur(${blur}px)` });

// where a chapter's words are all in and sharp: () => [from, to], page px (rest.js)
const rest = (tl, inAt) => () => {
  const { start, end } = tl.scrollTrigger, at = (t) => start + (t / tl.duration()) * (end - start);
  return [at(inAt), at(tl.labels.out)];
};

// One story chapter, after Noomo: its text stays still in the middle of the screen (it is sticky, see style.css)
// while you scroll through the chapter. The line's words blur in one by one, then the sub line's, both hold, sharp,
// for most of the chapter, then blur out just before the next chapter's text takes over. `start`: where in the
// scroll it begins (default: the moment the chapter's text settles in place). `hold`: extra stillness, for a long chapter
// (so its words still come and go at the others' pace).
export function scrubChapter(section, { reduce, start = 'top top', hold = 0 } = {}) {
  const line = section.querySelector('.line'), sub = section.querySelector('.story-sub');
  // Phones: pin the chapter's text to the screen. A "sticky" box is nudged up and down by a point or two on each
  // frame of a finger scroll there (the text shivers); a fixed one stays put, and the fades below show only one at a time.
  if (CALM) section.classList.add('held');
  const st = { trigger: section, start, end: 'bottom bottom', scrub: reduce ? true : 0.9 };
  if (reduce) {
    gsap.timeline({ scrollTrigger: st }).fromTo([line, sub], { opacity: 0 }, { opacity: 1, duration: 1 })
      .to({}, { duration: 2 }).to([line, sub], { opacity: 0, duration: 1 });
    return;
  }
  if (CALM) {                                       // phones: whole blocks, following the finger with no lag
    const text = sub ? [line, sub] : [line];
    const calm = gsap.timeline({ scrollTrigger: { ...st, scrub: true } })
      .fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0)
      .to({}, { duration: 2.2 + hold })
      .to(text, { opacity: 0, duration: 0.6 }, 'out');
    return rest(calm, 0.6);
  }
  const lw = splitWords(line), sw = sub ? splitWords(sub) : [];
  const tl = gsap.timeline({ scrollTrigger: st })
    .fromTo(lw, HIDDEN, { ...SHOWN, stagger: 0.1, duration: 0.5, ease: 'power2.out' }, 0)
    .fromTo(sw, HIDDEN, { ...SHOWN, stagger: 0.03, duration: 0.5, ease: 'power2.out' }, 0.4)
    .to({}, { duration: 1.7 + hold })  // hold, fully sharp, while the scene changes round it
    .addLabel('out')
    .to(lw, { ...gone(-36, 12), stagger: 0.06, duration: 0.4, ease: 'power2.in' }, 'out')
    .to(sw, { ...gone(-24, 10), stagger: 0.02, duration: 0.4, ease: 'power2.in' }, 'out+=0.05');
  return rest(tl, tl.labels.out - 1.7 - hold);
}

// The story's last words: they arrive as the flower opens, hold while the garden grows, then leave.
export function scrubFinale(section, { reduce } = {}) {
  const big = section.querySelector('.lt-big');
  if (CALM) section.classList.add('held');
  const tl = gsap.timeline({ scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: CALM || reduce ? true : 0.9 } });
  if (CALM || reduce) {
    tl.to({}, { duration: 0.01 }, 0).fromTo(big, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 2.6).to(big, { opacity: 0, duration: 0.5 }, 5.2);
    return;
  }
  const words = splitWords(big);
  tl.to({}, { duration: 0.01 }, 0)
    .fromTo(words, HIDDEN, { ...SHOWN, stagger: 0.12, duration: 0.6, ease: 'power2.out' }, 2.5)
    .to(words, { ...gone(-36, 12), stagger: 0.05, duration: 0.4, ease: 'power2.in' }, 5.1)
    .to({}, { duration: 0.01 }, 5.69);
}

// Played once when the element enters the viewport (section headings, quotes).
export function playOnEnter(el, { reduce, trigger = el, start = 'top 85%', delay = 0, end = null } = {}) {
  const words = splitWords(el);
  if (reduce) return;
  if (end) gsap.set(words, HIDDEN);
  gsap.fromTo(words, HIDDEN, {
    ...SHOWN, stagger: 0.06, duration: 0.9, delay, ease: 'power3.out',
    // with an `end`, they follow the scroll between the two, and leave again when you scroll back up
    scrollTrigger: end ? { trigger, start, end, scrub: 0.9 } : { trigger, start, once: true },
  });
}
