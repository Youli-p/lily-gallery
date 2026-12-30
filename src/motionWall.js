// Digital Art wall, after qart.gallery's "Art, and Culture in Motion".
// As the section scrolls into view, the pieces bloom outward from a tight cluster behind the heading into a
// ring of six around it (5-column grid, heading across the middle). Each column starts at a different size (centre largest, edges smallest) so the opening reads
// with depth. The heading never moves; the pieces arrange themselves around it. Then the section holds for a
// moment and scrolls on.
// Phones get a plain grid that fades in; reduced motion shows the finished wall.
import gsap from 'gsap';

// Starting size per column, outer → centre → outer (qart uses 0.5 / 0.6 / 0.7).
const COL_SCALE = [0.5, 0.6, 0.7, 0.6, 0.5];

export function startMotionWall({ reduce, joined }) {
  const grid = document.getElementById('artGrid');
  const tiles = [...grid.querySelectorAll('.mw-tile')];
  const mm = gsap.matchMedia();

  mm.add('(min-width: 900px) and (prefers-reduced-motion: no-preference)', () => {
    // Offset of a tile from the grid centre (offsetLeft/Top ignore transforms, so resizing stays correct).
    const off = (el) => ({
      x: grid.offsetWidth / 2 - (el.offsetLeft + el.offsetWidth / 2),
      y: grid.offsetHeight / 2 - (el.offsetTop + el.offsetHeight / 2),
    });
    const col = (el) => Math.round((el.offsetLeft / (grid.offsetWidth - el.offsetWidth)) * 4); // 0 … 4
    const start = (el) => COL_SCALE[col(el)];

    gsap.fromTo(tiles, {
      scale: (i, el) => start(el),
      // pulled in toward the centre: further for small (far) columns, and a little more vertically
      x: (i, el) => off(el).x * (1 - start(el)) * 1.1,
      y: (i, el) => off(el).y * (1 - start(el)) * 1.5,
      autoAlpha: 0,
      filter: joined ? 'blur(14px)' : 'blur(0px)', // out of focus, like the flower they come from
    }, {
      scale: 1, x: 0, y: 0, autoAlpha: 1, filter: 'blur(0px)',
      ease: 'power2.out',
      stagger: { each: 0.03, from: 'edges' }, // inner pieces lead, the outer ones arrive a breath later
      scrollTrigger: { trigger: '#art', start: joined ? 'top -36%' : 'top 85%', end: joined ? 'top -108%' : 'top top', scrub: 1.4, invalidateOnRefresh: true },
    });

    // joined to the story (scroll.js): the small lines and the faint grid come in with the pieces, out of the same light
    if (joined) gsap.fromTo('#art', { '--in': 0 }, { '--in': 1, ease: 'none', scrollTrigger: { trigger: '#art', start: 'top -70%', end: 'top -108%', scrub: true } });

    return () => gsap.set(tiles, { clearProps: 'transform,opacity,visibility,filter' });
  });

  if (!reduce) {
    mm.add('(max-width: 899px)', () => {
      tiles.forEach((el, i) => gsap.from(el, {
        opacity: 0, y: 30, scale: 0.96, duration: 0.8, delay: (i % 2) * 0.08, ease: 'power2.out',
        scrollTrigger: { trigger: el, start: 'top 92%' },
      }));
    });
  }
}
