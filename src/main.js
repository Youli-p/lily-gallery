import './style.css';
import { createLilyScene } from './lily.js';
import { fillGrid, ART, SIDE } from './tiles.js';

const debug = new URLSearchParams(location.search).has('debug');
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const mobile = innerWidth < 700;

fillGrid('artGrid', ART, 0);
fillGrid('sideGrid', SIDE, 3);

const lily = createLilyScene(document.getElementById('c'), { debug, reduce, mobile });

if (debug) {
  import('./debug.js').then(({ startDebug }) => startDebug(lily));
} else {
  import('./scroll.js').then(({ startSite }) => startSite(lily, { reduce, mobile }));
  import('./cursor.js').then(({ startCursor }) => startCursor({ reduce }));
  import('./sound.js').then(({ startSound }) => startSound(lily));
}
