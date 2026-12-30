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

// Scroll-scrubbed: words blur in as the line rises into view and blur out again as it leaves.
// `range` swaps in other scroll positions, e.g. to hold a line on screen through a pinned scene.
export function scrubLine(el, { reduce, range } = {}) {
  const start = range?.start ?? 'top 85%';
  if (CALM && !reduce) {
    gsap.timeline({ scrollTrigger: { trigger: range?.trigger ?? el, start, end: range?.end ?? 'bottom 10%', scrub: true } })
      .fromTo(el, { opacity: 0 }, { opacity: 1, duration: 0.5 })
      .to({}, { duration: range?.hold ?? 0.9 })
      .to(el, { opacity: 0, duration: 0.45 });
    return;
  }
  const words = splitWords(el);
  if (reduce) {
    gsap.fromTo(el, { opacity: 0 }, { opacity: 1, scrollTrigger: { trigger: el, start, end: 'top 55%', scrub: true } });
    return;
  }
  gsap.timeline({ scrollTrigger: { trigger: range?.trigger ?? el, start, end: range?.end ?? 'bottom 10%', scrub: 0.6 } })
    .fromTo(words, HIDDEN, { ...SHOWN, stagger: 0.12, duration: 0.5, ease: 'power2.out' })
    .to(words, { duration: range?.hold ?? 0.9 }) // hold, fully sharp, while it's in the middle of the screen
    .to(words, { ...gone(-36, 12), stagger: 0.08, duration: 0.45, ease: 'power2.in' });
}

// One story chapter, after Noomo: its text stays still in the middle of the screen (it is sticky, see style.css)
// while you scroll through the chapter. The line's words blur in one by one, then the sub line's, both hold, sharp,
// for most of the chapter, then blur out just before the next chapter's text takes over. `start`: where in the
// scroll it begins (default: the moment the chapter's text settles in place).
export function scrubChapter(section, { reduce, start = 'top top' } = {}) {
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
  const box = section.firstElementChild;
  if (CALM) {                                       // phones: whole blocks, following the finger with no lag
    const text = sub ? [line, sub] : [line];
    gsap.timeline({ scrollTrigger: { ...st, scrub: true } })
      .fromTo(box, { '--veil': 0 }, { '--veil': 1, duration: 0.6 }, 0)
      .fromTo(text, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 0)
      .to({}, { duration: 2.2 })
      .to(text, { opacity: 0, duration: 0.6 }, 'out')
      .to(box, { '--veil': 0, duration: 0.6 }, 'out');
    return;
  }
  const lw = splitWords(line), sw = sub ? splitWords(sub) : [];
  // the veil: a soft dark glow behind the text that comes and goes with it, so the words keep their contrast
  // where they cross the bright glass (style.css: .story>div::before)
  gsap.timeline({ scrollTrigger: st })
    .fromTo(box, { '--veil': 0 }, { '--veil': 1, duration: 0.6, ease: 'power1.out' }, 0)
    .fromTo(lw, HIDDEN, { ...SHOWN, stagger: 0.1, duration: 0.5, ease: 'power2.out' }, 0)
    .fromTo(sw, HIDDEN, { ...SHOWN, stagger: 0.03, duration: 0.5, ease: 'power2.out' }, 0.4)
    .to({}, { duration: 1.7 })  // hold, fully sharp, while the scene changes round it
    .addLabel('out')
    .to(box, { '--veil': 0, duration: 0.5, ease: 'power1.in' }, 'out+=0.1')
    .to(lw, { ...gone(-36, 12), stagger: 0.06, duration: 0.4, ease: 'power2.in' }, 'out')
    .to(sw, { ...gone(-24, 10), stagger: 0.02, duration: 0.4, ease: 'power2.in' }, 'out+=0.05');
}

// The story's last words: they arrive as the flower opens, hold while the garden grows, then leave.
export function scrubFinale(section, { reduce } = {}) {
  const big = section.querySelector('.lt-big');
  if (CALM) section.classList.add('held');
  const tl = gsap.timeline({ scrollTrigger: { trigger: section, start: 'top top', end: 'bottom bottom', scrub: CALM || reduce ? true : 0.9 } });
  if (CALM || reduce) {
    tl.to({}, { duration: 0.01 }, 0).fromTo(big, { opacity: 0 }, { opacity: 1, duration: 0.6 }, 1.5).to(big, { opacity: 0, duration: 0.5 }, 5.2);
    return;
  }
  const words = splitWords(big);
  tl.to({}, { duration: 0.01 }, 0)
    .fromTo(words, HIDDEN, { ...SHOWN, stagger: 0.12, duration: 0.6, ease: 'power2.out' }, 1.5)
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

// Played immediately (hero text on load).
export function playNow(el, { reduce, delay = 0 } = {}) {
  const words = splitWords(el);
  if (reduce) return;
  gsap.fromTo(words, HIDDEN, { ...SHOWN, stagger: 0.05, duration: 1, delay, ease: 'power3.out' });
}
