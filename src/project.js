// Side project pages: the custom cursor, blocks that rise in as you scroll, and a trailer that loads YouTube only
// once it is played (so nothing is sent to YouTube before that).
import { startCursor } from './cursor.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
startCursor({ reduce });

if (!reduce) {
  const seen = new IntersectionObserver((list) => {
    for (const e of list) if (e.isIntersecting) { e.target.classList.add('in'); seen.unobserve(e.target); }
  }, { rootMargin: '0px 0px -8% 0px' });
  document.querySelectorAll('.pj-hero > *, .pj-film, .pj-sec > .num, .pj-sec > h2, .pj-cols > *, .pj-nums li, .pj-pair figure, .pj-places figure, .pj-takes li, .pj-note, .pj-intro, .pj-wide, .pj-roles article, .pj-tools, .pj-time li, .pj-photos img, .pj-quote, .pj-two p, .pj-end .wrap')
    .forEach((el) => { el.classList.add('rise'); seen.observe(el); });
}

document.querySelectorAll('.pj-film').forEach((film) => {
  film.querySelector('.pj-play').addEventListener('click', () => {
    const f = document.createElement('iframe');
    f.src = `https://www.youtube-nocookie.com/embed/${film.dataset.video}?autoplay=1&rel=0`;
    f.title = film.dataset.title || 'Trailer';
    f.allow = 'autoplay; encrypted-media; fullscreen; picture-in-picture';
    f.referrerPolicy = 'strict-origin-when-cross-origin';
    f.allowFullscreen = true;
    film.classList.add('is-on');
    film.replaceChildren(f);
    f.focus();
  });
});
