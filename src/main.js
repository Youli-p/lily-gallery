import './style.css';
import { createLilyScene } from './lily.js';
import { fillGrid, fillGrowing, fillArtWall, ART, SIDE, GROWING } from './tiles.js';
import { startIntro } from './intro.js';

const debug = new URLSearchParams(location.search).has('debug');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = innerWidth < 700;

fillArtWall('artGrid', ART);
fillGrid('sideGrid', SIDE, 3);
fillGrowing('growing', GROWING);

// the logo: glide back to the top of the page (scroll.js does the glide; without it, a plain jump)
document.querySelector('nav .mark')?.addEventListener('click', (e) => {
  e.preventDefault();
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
  const go = new Event('go-top', { cancelable: true });
  if (dispatchEvent(go)) scrollTo(0, 0); // nobody glided it: jump
});

const lily = createLilyScene(document.getElementById('c'), { debug, reduce, mobile });
// arriving at a section (from a project page, say): no opening, straight there
const arriving = !debug && location.hash.length > 1 && document.getElementById(location.hash.slice(1));
startIntro(lily, { reduce, skip: debug || arriving });

if (debug) {
  import('./debug.js').then(({ startDebug }) => startDebug(lily));
} else {
  import('./scroll.js').then(({ startSite }) => {
    const site = startSite(lily, { reduce, mobile });
    if (arriving) site.land(arriving);
  });
  import('./cue.js').then(({ startCue }) => startCue());
  import('./cursor.js').then(({ startCursor }) => startCursor({ reduce }));
  import('./viewer.js').then(({ startViewer }) => startViewer(ART, { reduce }));
  import('./sound.js').then(({ startSound }) => startSound());
  import('./reimagine.js').then(({ startReimagine }) => startReimagine(lily));
  import('./contact.js').then(({ startContact }) => startContact({ reduce }));
}
