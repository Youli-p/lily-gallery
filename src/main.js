import './style.css';
import { createLilyScene } from './lily.js';
import { fillGrid, fillArtWall, ART, SIDE } from './tiles.js';
import { startIntro } from './intro.js';

const debug = new URLSearchParams(location.search).has('debug');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = innerWidth < 700;

fillArtWall('artGrid', ART);
fillGrid('sideGrid', SIDE, 3);

// the scroll cue goes once people start scrolling, and comes back if they return to the very top
const cue = document.querySelector('.cue');
if (cue) {
  const sync = () => cue.classList.toggle('gone', scrollY > 24);
  addEventListener('scroll', sync, { passive: true }); sync();
}

// the logo: glide back to the top of the page (scroll.js does the glide; without it, a plain jump)
document.querySelector('nav .mark')?.addEventListener('click', (e) => {
  e.preventDefault();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const go = new Event('go-top', { cancelable: true });
  if (dispatchEvent(go)) scrollTo(0, 0); // nobody glided it: jump
});

const lily = createLilyScene(document.getElementById('c'), { debug, reduce, mobile });
startIntro(lily, { reduce, skip: debug });

if (debug) {
  import('./debug.js').then(({ startDebug }) => startDebug(lily));
} else {
  import('./scroll.js').then(({ startSite }) => startSite(lily, { reduce, mobile }));
  import('./cursor.js').then(({ startCursor }) => startCursor({ reduce }));
  import('./viewer.js').then(({ startViewer }) => startViewer(ART, { reduce }));
  import('./sound.js').then(({ startSound }) => startSound(lily));
  import('./reimagine.js').then(({ startReimagine }) => startReimagine(lily));
  import('./contact.js').then(({ startContact }) => startContact({ reduce }));
}
